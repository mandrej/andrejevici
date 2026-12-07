import type { NotifyOptions } from '@/stores/toast/types'

/** Group key for the update toast: a repeated announcement replaces the first instead of stacking. */
export const UPDATE_TOAST_GROUP = 'app-update'

/** The only slice of `ServiceWorker` the watcher needs. */
export interface UpdateWorkerLike {
  state: string
  addEventListener: (type: 'statechange', handler: () => void) => void
}

export interface UpdateRegistrationLike {
  waiting: UpdateWorkerLike | null
  installing: UpdateWorkerLike | null
  addEventListener: (type: 'updatefound', handler: () => void) => void
  update?: () => unknown
}

export interface UpdateContainerLike {
  controller: unknown
  getRegistration: () => Promise<UpdateRegistrationLike | null | undefined>
  addEventListener: (type: 'controllerchange', handler: () => void) => void
  removeEventListener?: (type: 'controllerchange', handler: () => void) => void
}

export interface UpdateWatcherDeps {
  serviceWorker: UpdateContainerLike
  notify: (options: NotifyOptions) => void
  reload: () => void
  /** Registers the `online` listener; return an unsubscribe function so cleanup can remove it. */
  onOnline?: (handler: () => void) => (() => void) | void
}

export const updateToastOptions = (reload: () => void): NotifyOptions => ({
  group: UPDATE_TOAST_GROUP,
  icon: 'sym_r_new_releases',
  message: 'A new version is available.',
  caption: 'Reload to get the latest version of the site.',
  timeout: 0,
  actions: [{ label: 'Reload', icon: 'sym_r_refresh', handler: reload }],
})

/**
 * A production deploy replaces `/sw.js`, but an already-registered worker keeps serving the
 * precached shell until every tab closes. Tell the user instead of letting them run stale code.
 *
 * Framework-agnostic and store-unaware like `UploadTracker`: the host passes in the service worker
 * container, the notifier and the reload, so the behaviour is testable without a DOM or Firebase.
 * Returns a disposer that removes the listeners it added.
 */
export const watchForUpdate = (deps: UpdateWatcherDeps): (() => void) => {
  const { serviceWorker, notify, reload, onOnline } = deps

  let announced = false
  let disposed = false
  const hadController = Boolean(serviceWorker.controller)

  /**
   * Announce at most once per page load. Several paths can notice the same new worker (`waiting`
   * on load, `updatefound`, `controllerchange`), and `controllerchange` also fires after the very
   * first install; the flag makes the first signal win and the rest no-ops.
   */
  const announce = () => {
    if (announced || disposed) return
    announced = true
    notify(updateToastOptions(reload))
  }

  const onControllerChange = () => {
    // The very first install also claims the page; that is not an update.
    if (hadController) announce()
  }
  serviceWorker.addEventListener('controllerchange', onControllerChange)

  void serviceWorker.getRegistration().then((reg) => {
    if (disposed || !reg) return
    if (reg.waiting) announce()
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && hadController) announce()
      })
    })
  })

  // Coming back online is the cheap moment to ask Firebase Hosting for a new worker.
  const stopOnline = onOnline?.(() => {
    void serviceWorker.getRegistration().then((reg) => {
      if (!disposed) reg?.update?.()
    })
  })

  return () => {
    disposed = true
    serviceWorker.removeEventListener?.('controllerchange', onControllerChange)
    if (typeof stopOnline === 'function') stopOnline()
  }
}
