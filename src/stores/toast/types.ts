/**
 * Notification options understood by `notify()` in `@/stores/toastStore`, which renders them
 * through Sonner.
 */
export interface NotifyOptions {
  type?: 'info' | 'warning' | 'positive' | 'negative' | 'ongoing' | 'external'
  message?: string
  caption?: string
  icon?: string
  timeout?: number
  spinner?: boolean
  group?: boolean | string
  html?: boolean
  multiLine?: boolean
  position?: string
  actions?: Array<{ label?: string; icon?: string; color?: string; handler?: () => void }>
}
