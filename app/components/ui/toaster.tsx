import {
  Toast,
  ToastAction,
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

import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'

const icons = {
  success: <CircleCheckIcon className="size-4" />,
  info: <InfoIcon className="size-4" />,
  warning: <TriangleAlertIcon className="size-4" />,
  error: <OctagonXIcon className="size-4" />,
  loading: <Loader2Icon className="size-4 animate-spin" />,
} as const

const tones: Record<string, string> = {
  success:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  error:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200',
  warning:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
  info: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200',
}

function Toaster() {
  return (
    <ToastRegion side="bottom" align="end" className="upflow-toasts">
      {(item: { type?: string }) => (
        <Toast
          className={cn(
            'bg-popover text-popover-foreground flex items-start gap-2 rounded-md border p-4 pr-9 text-sm shadow-lg',
            item.type && tones[item.type],
          )}
        >
          {item.type && item.type in icons && (
            <span className="mt-0.5 shrink-0" aria-hidden="true">
              {icons[item.type as keyof typeof icons]}
            </span>
          )}
          <div className="grid gap-1">
            <ToastTitle className="font-medium" />
            <ToastDescription className="opacity-90" />
          </div>
          {/* Renders only for a toast with an action, like Undo */}
          <ToastAction className="focus-visible:ring-ring ml-auto shrink-0 self-center rounded-sm border border-current/30 px-2 py-1 text-xs font-medium hover:bg-current/10 focus-visible:ring-2 focus-visible:outline-hidden" />
          <ToastClose
            aria-label={m.ui_close()}
            className="absolute top-3 right-3 rounded-xs opacity-70 hover:opacity-100"
          >
            <XIcon className="size-4" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  )
}

export { Toaster, toast }
