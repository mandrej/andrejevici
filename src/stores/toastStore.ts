import { createElement } from 'react'
import { toast, type ExternalToast } from 'sonner'
import { ToastCard } from '@/components/atoms/AppToast'
import type { NotifyOptions } from '@/stores/toast/types'

export type { NotifyOptions }

type ToastPosition = NonNullable<ExternalToast['position']>

const positions = new Set<ToastPosition>([
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'top-center',
  'bottom-center',
])

const DEFAULT_TIMEOUT = 5000

/**
 * Shows a notification through Sonner, keeping the `NotifyOptions` contract the app already
 * uses. A truthy `group` becomes the Sonner toast id, so a later call with the same group
 * replaces the toast on screen instead of stacking another one. `timeout: 0` disables the
 * auto-dismiss (Sonner's infinite duration), which is how long-running progress toasts stay up.
 */
export const notify = (options: NotifyOptions): string | number => {
  const { group, timeout = DEFAULT_TIMEOUT, position } = options
  const sonnerPosition = position as ToastPosition | undefined

  return toast.custom((id) => createElement(ToastCard, { id, ...options }), {
    id: group ? String(group) : undefined,
    duration: timeout > 0 ? timeout : Number.POSITIVE_INFINITY,
    ...(sonnerPosition && positions.has(sonnerPosition) ? { position: sonnerPosition } : {}),
  })
}

/** Dismisses a toast by the id returned from `notify`, or every toast when omitted. */
export const dismissToast = (id?: string | number): string | number => toast.dismiss(id)
