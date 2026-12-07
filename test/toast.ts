import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { toast, type ToastT } from 'sonner'
import { notify } from '@/stores/toastStore'

/** The live Sonner toast for an id, ignoring entries already marked for removal. */
const active = (id: string): ToastT | undefined =>
  toast.getToasts().find((entry): entry is ToastT => entry.id === id && !('dismiss' in entry))

describe('notify', () => {
  test('a group updates the existing toast instead of stacking another one', () => {
    notify({ group: 'toast-group', message: 'first', timeout: 0 })
    notify({ group: 'toast-group', message: 'second', timeout: 0 })

    const matching = toast.getToasts().filter((entry) => entry.id === 'toast-group')
    assert.equal(matching.length, 1, 'the second call must replace the first toast')
  })

  test('timeout 0 is an infinite duration and other timeouts pass through', () => {
    notify({ group: 'toast-timeout-zero', message: 'persistent', timeout: 0 })
    notify({ group: 'toast-timeout-set', message: 'temporary', timeout: 2500 })
    notify({ group: 'toast-timeout-default', message: 'default' })

    assert.equal(active('toast-timeout-zero')?.duration, Number.POSITIVE_INFINITY)
    assert.equal(active('toast-timeout-set')?.duration, 2500)
    assert.equal(active('toast-timeout-default')?.duration, 5000)
  })

  test('notifications without a group are separate toasts', () => {
    notify({ message: 'one' })
    notify({ message: 'two' })

    const ungrouped = toast.getToasts().filter((entry) => typeof entry.id === 'number')
    assert.equal(ungrouped.length, 2, 'each ungrouped notification gets its own toast')
  })
})
