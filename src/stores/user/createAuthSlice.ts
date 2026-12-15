import type { StateCreator } from 'zustand'
import CONFIG from '@/config'
import { auth } from '@/firebase'
import { doc, setDoc, getDoc, getDocs, query, Timestamp, limit } from 'firebase/firestore'
import { signInWithPopup, GoogleAuthProvider, type User } from 'firebase/auth'
import type { MyUserType } from '@/helpers/models'
import notify from '@/helpers/notify'
import { userCollection } from '@/helpers/collections'
import { migrateUserDoc } from '@/helpers/users'
import { dummy, formatDatum } from '@/helpers'
import type { UserStore, AuthSliceState, AuthSliceActions } from '@/stores/user/types'

/** Fire-and-forget analytics; the SDK is loaded on demand so it stays off the first paint. */
const logAnalyticsEvent = (eventName: string, eventParams?: Record<string, unknown>) => {
  void import('@/analytics').then(({ trackEvent }) => trackEvent(eventName, eventParams))
}

const provider = new GoogleAuthProvider()
provider.addScope('profile')
provider.addScope('email')

export let resolveAuthReady!: () => void
export const authReady = new Promise<void>((resolve) => {
  resolveAuthReady = resolve
})

export const createAuthSlice: StateCreator<UserStore, [], [], AuthSliceState & AuthSliceActions> = (
  set,
  get,
) => ({
  user: null,
  isFreshLogin: false,
  initialized: false,
  signingIn: false,

  storeUser: async (user: User) => {
    const email = (user.email || '').trim().toLowerCase()
    const userRef = doc(userCollection(), email)
    let userSnap = await getDoc(userRef)
    const now = Timestamp.fromDate(new Date())
    const isFresh = get().isFreshLogin

    // Builds before 27 Sep 2026 keyed `User` documents by uid, so a returning user may still only
    // have one under that key. Move it onto the email before reading, or this sign-in would create
    // a duplicate profile that loses the permissions an administrator had already granted.
    if (!userSnap.exists() && user.uid && email) {
      if (await migrateUserDoc(user.uid, email)) {
        userSnap = await getDoc(userRef)
      }
    }

    if (userSnap.exists()) {
      const data = userSnap.data() as MyUserType
      const lastLogin = data.timestamp instanceof Timestamp ? data.timestamp.toMillis() : 0
      const isExpired = !lastLogin || Date.now() - lastLogin > CONFIG.loginDays * 86400000

      if (isExpired && !isFresh) {
        await auth().signOut()
        get().clearAuth()
        resolveAuthReady()
        return
      }

      if (isFresh) {
        data.timestamp = now
        logAnalyticsEvent('sign_in', {
          text: 'existing fresh',
          when: formatDatum(new Date(), 'DD.MM.YYYY HH:mm'),
          who: email ? dummy(email) : 'anonymous',
        })
        const { id: _id, ...saveData } = data
        await setDoc(userRef, saveData, { merge: true })
      }

      // Only prompt for push consent when returning after a long absence and not yet subscribed
      const askPush = !isFresh && !data.allowPush && isExpired
      set({
        user: { ...data, id: email },
        allowPush: data.allowPush,
        askPush,
        isFreshLogin: false,
        initialized: true,
        signingIn: get().signingIn && !data.nick,
      })
    } else {
      const isFirstUser = (await getDocs(query(userCollection(), limit(1)))).empty
      const allowPush = isFirstUser
      const askPush = isFirstUser

      logAnalyticsEvent('sign_in', {
        text: 'new user',
        when: formatDatum(new Date(), 'DD.MM.YYYY HH:mm'),
        who: email ? dummy(email) : 'anonymous',
      })

      const newUser: MyUserType = {
        name: user.displayName || '',
        email,
        // First user bootstraps as admin; subsequent users get no nick until admin assigns one
        nick: isFirstUser ? 'admin' : '',
        id: email,
        isAuthorized: isFirstUser,
        isAdmin: isFirstUser,
        allowPush: isFirstUser,
        timestamp: now,
      }

      set({
        user: newUser,
        allowPush,
        askPush,
        isFreshLogin: false,
        initialized: true,
        signingIn: get().signingIn && !newUser.nick,
      })

      const { id: _id, ...saveUser } = newUser
      await setDoc(userRef, saveUser, { merge: true })
    }

    if (get().allowPush) {
      await get().refreshToken()
    }

    resolveAuthReady()
  },

  signIn: async () => {
    const currentUser = get().user
    if (currentUser?.id) {
      await auth().signOut()
      get().clearAuth()
    } else {
      try {
        set({ isFreshLogin: true, signingIn: true })
        const result = await signInWithPopup(auth(), provider)
        if (process.env.NODE_ENV === 'development') {
          console.log(`Auth user: ${result.user.email}`)
        }
      } catch (err) {
        set({ isFreshLogin: false, signingIn: false })
        notify({
          type: 'negative',
          message: 'An error occurred during sign-in. ' + String(err),
          icon: 'sym_r_error',
        })
      }
    }
  },

  clearAuth: () => {
    set({
      user: null,
      token: null,
      allowPush: false,
      askPush: false,
      initialized: true,
      signingIn: false,
    })
  },
})
