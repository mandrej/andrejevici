import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { UPDATE_TOAST_GROUP, watchForUpdate } from '@/helpers/swUpdate'
import type {
  UpdateContainerLike,
  UpdateRegistrationLike,
  UpdateWorkerLike,
} from '@/helpers/swUpdate'
import type { NotifyOptions } from '@/stores/toast/types'

type Handler = () => void

/** Collects listeners so a test can fire them by name, as the browser would. */
const listeners = () => {
  const registered: Record<string, Handler[]> = {}
  return {
    addEventListener: (type: string, handler: Handler) => {
      ;(registered[type] ??= []).push(handler)
    },
    removeEventListener: (type: string, handler: Handler) => {
      registered[type] = (registered[type] ?? []).filter((h) => h !== handler)
    },
    fire: (type: string) => registered[type]?.forEach((h) => h()),
    count: (type: string) => registered[type]?.length ?? 0,
  }
}

const worker = (): UpdateWorkerLike & { setState: (state: string) => void; fire: () => void } => {
  const set = listeners()
  let state = 'installing'
  return {
    get state() {
      return state
    },
    addEventListener: (_type, handler) => set.addEventListener(_type, handler),
    setState: (next) => {
      state = next
      set.fire('statechange')
    },
    fire: () => set.fire('statechange'),
  }
}

const registration = (
  overrides: Partial<UpdateRegistrationLike> = {},
): UpdateRegistrationLike & { setUpdateFound: (installing: UpdateWorkerLike | null) => void } => {
  const set = listeners()
  // `installing` only means anything once `updatefound` has fired, so it starts null, as in the browser.
  let installing: UpdateWorkerLike | null = null
  const reg: UpdateRegistrationLike = {
    waiting: null,
    ...overrides,
    get installing() {
      return installing
    },
    addEventListener: (type, handler) => set.addEventListener(type, handler),
  }
  return Object.assign(reg, {
    setUpdateFound: (w: UpdateWorkerLike | null) => {
      installing = w
      set.fire('updatefound')
    },
  })
}

interface Harness {
  deps: Parameters<typeof watchForUpdate>[0]
  events: ReturnType<typeof listeners>
  notifications: NotifyOptions[]
  reloads: number
  /** Fires the `online` listener the watcher installed, if it asked for one. */
  goOnline: () => void
  onlineListeners: () => number
}

const harness = (
  options: {
    controller?: unknown
    reg?: UpdateRegistrationLike | null
    withOnline?: boolean
  } = {},
): Harness => {
  const events = listeners()
  const notifications: NotifyOptions[] = []
  const online = listeners()
  let reloads = 0
  const serviceWorker: UpdateContainerLike = {
    controller: 'controller' in options ? options.controller : {},
    addEventListener: events.addEventListener,
    removeEventListener: events.removeEventListener,
    getRegistration: () => Promise.resolve(options.reg),
  }
  const deps: Parameters<typeof watchForUpdate>[0] = {
    serviceWorker,
    notify: (o) => notifications.push(o),
    reload: () => reloads++,
    onOnline: options.withOnline
      ? (handler) => {
          online.addEventListener('online', handler)
          return () => online.removeEventListener('online', handler)
        }
      : undefined,
  }
  return {
    deps,
    events,
    notifications,
    get reloads() {
      return reloads
    },
    goOnline: () => online.fire('online'),
    onlineListeners: () => online.count('online'),
  }
}

/** Runs the watcher's `getRegistration().then(...)` continuation. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const announceCount = (h: Harness) =>
  h.notifications.filter((n) => n.group === UPDATE_TOAST_GROUP).length

describe('watchForUpdate', () => {
  test('a controlled page announces a waiting worker once, after the registration resolves', async () => {
    const reg = registration({ waiting: worker() })
    const h = harness({ reg })

    watchForUpdate(h.deps)
    assert.equal(announceCount(h), 0, 'nothing is known until getRegistration resolves')

    await settle()
    assert.equal(announceCount(h), 1)
    assert.equal(h.notifications[0].message, 'A new version is available.')
    assert.equal(h.notifications[0].timeout, 0, 'the update toast must not auto-dismiss')
  })

  test('announced = true suppresses a second announcement from another signal', async () => {
    const installing = worker()
    const reg = registration({ waiting: worker() })
    const h = harness({ reg })

    watchForUpdate(h.deps)
    await settle()
    assert.equal(announceCount(h), 1, 'the waiting worker announced')

    // The same update is then noticed again through `updatefound` → `installed` and
    // `controllerchange`. Both must be no-ops now that `announced` is true.
    reg.setUpdateFound(installing)
    installing.setState('installed')
    h.events.fire('controllerchange')
    assert.equal(announceCount(h), 1)
  })

  test('announced = true means a second controllerchange cannot re-toast', () => {
    const h = harness({ reg: null })

    watchForUpdate(h.deps)
    h.events.fire('controllerchange')
    h.events.fire('controllerchange')
    h.events.fire('controllerchange')

    assert.equal(announceCount(h), 1)
  })

  test('without a prior controller the first install is not announced', async () => {
    const installing = worker()
    const reg = registration()
    reg.setUpdateFound(installing)
    const h = harness({ controller: null, reg })

    watchForUpdate(h.deps)
    await settle()

    installing.setState('installed')
    h.events.fire('controllerchange')
    assert.equal(announceCount(h), 0, 'the very first install claims the page; it is not an update')
  })

  test('announced stays false while an installing worker is not yet installed', async () => {
    const installing = worker()
    const h = harness({ reg: registration() })
    const reg = (await h.deps.serviceWorker.getRegistration())!

    watchForUpdate(h.deps)
    await settle()
    ;(reg as ReturnType<typeof registration>).setUpdateFound(installing)
    installing.setState('installing')
    installing.setState('activated')
    assert.equal(announceCount(h), 0, 'only `installed` counts')

    // The guard was never consumed, so the real signal still works.
    installing.setState('installed')
    assert.equal(announceCount(h), 1)
  })

  test('no registration leaves announced false and the controllerchange path usable', async () => {
    const h = harness({ reg: null })

    watchForUpdate(h.deps)
    await settle()
    assert.equal(announceCount(h), 0)

    h.events.fire('controllerchange')
    assert.equal(announceCount(h), 1)
  })

  test('the toast reload action reloads the page', async () => {
    const h = harness({ reg: registration({ waiting: worker() }) })

    watchForUpdate(h.deps)
    await settle()

    h.notifications[0].actions?.[0].handler?.()
    assert.equal(h.reloads, 1)
  })

  test('going online asks for a new worker', async () => {
    let updates = 0
    const reg = Object.assign(registration(), {
      update: () => {
        updates++
      },
    })
    const h = harness({ reg, withOnline: true })

    watchForUpdate(h.deps)
    await settle()

    h.goOnline()
    await settle()
    assert.equal(updates, 1)
  })

  test('dispose stops further announcements', async () => {
    const reg = registration()
    const h = harness({ reg, withOnline: true })

    const dispose = watchForUpdate(h.deps)
    dispose()

    h.events.fire('controllerchange')
    h.goOnline()
    await settle()

    assert.equal(announceCount(h), 0)
    assert.equal(h.onlineListeners(), 0, 'the online listener is removed')
  })
})
