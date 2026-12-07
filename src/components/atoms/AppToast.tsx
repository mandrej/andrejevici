'use client'

import React from 'react'
import { Toaster, toast } from 'sonner'
import { useTheme } from 'next-themes'
import AppIcon from '@/components/atoms/AppIcon'
import type { NotifyOptions } from '@/stores/toast/types'

export interface ToastCardProps extends NotifyOptions {
  id: string | number
}

const toastClass = (type: NotifyOptions['type']) => {
  const map: Record<string, string> = {
    positive: 'bg-emerald-600/95 text-white',
    negative: 'bg-red-600/95 text-white',
    warning: 'bg-amber-500/95 text-black',
    info: 'bg-sky-500/95 text-white',
    ongoing: 'bg-blue-600/95 text-white',
    external: 'bg-stone-600/95 text-white',
  }
  return map[type ?? 'info'] ?? 'bg-gray-800/95 text-white'
}

const defaultIcon = (type: NotifyOptions['type']) => {
  const map: Record<string, string> = {
    positive: 'check_circle',
    negative: 'error',
    warning: 'warning',
    info: 'info',
    ongoing: 'hourglass_empty',
    external: 'notifications',
  }
  return map[type ?? 'info'] ?? 'info'
}

/**
 * The visuals of a single Sonner toast. `AppToast` mounts the Sonner `<Toaster>`, and the
 * `notify` helper in `@/stores/toastStore` renders this card through `toast.custom`, so the
 * existing notification types, icons, captions and actions keep working.
 */
export const ToastCard: React.FC<ToastCardProps> = ({
  id,
  type,
  message,
  caption,
  icon,
  spinner,
  html,
  actions,
}) => {
  const dismiss = () => toast.dismiss(id)

  const handleAction = (handler?: () => void) => {
    if (handler) handler()
    dismiss()
  }

  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl cursor-pointer backdrop-blur-sm border border-white/10 transition-all duration-300 transform w-80 max-w-[calc(100vw-2rem)] ml-auto ${toastClass(
        type,
      )}`}
      onClick={dismiss}
    >
      {/* Spinner or Icon */}
      <div className="shrink-0">
        {spinner ? (
          <span
            aria-hidden="true"
            className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
          />
        ) : (
          <AppIcon name={icon || defaultIcon(type)} className="w-5 h-5 leading-none" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {html ? (
          <div
            className="text-sm font-medium leading-snug"
            dangerouslySetInnerHTML={{ __html: message || '' }}
          />
        ) : (
          <div className="text-sm font-medium leading-snug">{message || 'no message'}</div>
        )}
        {caption && <div className="text-xs opacity-75 mt-0.5 truncate">{caption}</div>}

        {/* Actions */}
        {actions && actions.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {actions.map((action, i) => (
              <button
                key={i}
                type="button"
                aria-label={action.label || 'Dismiss notification'}
                onClick={(e) => {
                  e.stopPropagation()
                  handleAction(action.handler)
                }}
                className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors flex items-center gap-1 ${
                  type === 'warning'
                    ? 'bg-black/10 hover:bg-black/20'
                    : 'bg-white/20 hover:bg-white/30'
                }`}
                style={action.color ? { color: action.color } : {}}
              >
                {action.icon && <AppIcon name={action.icon} className="w-4 h-4" />}
                {action.label && <span>{action.label}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Close */}
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={(e) => {
          e.stopPropagation()
          dismiss()
        }}
        className="shrink-0 opacity-60 hover:opacity-100 transition-opacity"
      >
        <AppIcon name="close" className="w-4 h-4" />
      </button>
    </div>
  )
}

/**
 * Mounts Sonner. Toasts are created imperatively by `notify()` in `@/stores/toastStore`, so
 * this only needs the viewport configuration the app used before: bottom-right, no stacking
 * overlap, and the same spacing as the old notifications layer.
 */
export const AppToast: React.FC = () => {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? 'dark' : resolvedTheme === 'light' ? 'light' : 'system'

  return (
    <Toaster
      position="bottom-right"
      theme={theme}
      expand
      visibleToasts={5}
      gap={8}
      offset={{ bottom: 16, right: 16 }}
      mobileOffset={{ bottom: 16, left: 16, right: 16 }}
    />
  )
}

export default AppToast
