import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  toast,
} from '@ui-sdk/react/toast'
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react'

import { m } from '~/app/paraglide/messages'

const icons = {
  success: (
    <CircleCheckIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
  ),
  info: <InfoIcon className="size-4" />,
  warning: (
    <TriangleAlertIcon className="size-4 text-amber-600 dark:text-amber-400" />
  ),
  error: <OctagonXIcon className="text-destructive size-4" />,
  loading: <Loader2Icon className="size-4 animate-spin" />,
} as const

/** The app's toast stack, bottom right. Call `toast()` from anywhere. */
function Toaster() {
  return (
    <ToastRegion side="bottom" align="end" className="upflow-toasts">
      {(item: { type?: string }) => (
        <Toast className="bg-popover text-popover-foreground flex items-start gap-2 rounded-md border p-4 pr-9 text-sm shadow-lg">
          {item.type && item.type in icons && (
            <span className="mt-0.5 shrink-0" aria-hidden="true">
              {icons[item.type as keyof typeof icons]}
            </span>
          )}
          <div className="grid gap-1">
            <ToastTitle className="font-medium" />
            <ToastDescription className="text-muted-foreground" />
          </div>
          <ToastClose
            aria-label={m.ui_close()}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-3 right-3 rounded-xs focus-visible:ring-2 focus-visible:outline-hidden"
          >
            <XIcon className="size-4" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  )
}

export { Toaster, toast }
