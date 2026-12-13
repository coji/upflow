import type { SubmissionResult } from '@conform-to/react'
import { useId } from 'react'
import type { FetcherWithComponents } from 'react-router'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/app/components/ui/alert-dialog'
import { Button } from '~/app/components/ui/button'
import { m } from '~/app/paraglide/messages'

export interface ConfirmDialogData {
  ok?: boolean
  lastResult?: SubmissionResult | null
  shouldConfirm?: boolean
}

interface ConfirmDialogProps {
  title: React.ReactNode
  desc: React.JSX.Element | string
  cancelBtnText?: string
  confirmText?: React.ReactNode
  destructive?: boolean
  fetcher: FetcherWithComponents<ConfirmDialogData>
  action?: string
  /** Hidden inputs submitted with the confirm button */
  children?: React.ReactNode
  /**
   * Visible inputs shown between the description and the buttons. Give each
   * input `form={formId}` so it is submitted with the confirm button.
   */
  fields?: (formId: string) => React.ReactNode
}

/**
 * Server-driven confirm dialog.
 * Opens when `fetcher.data?.shouldConfirm === true`.
 * Closes on cancel (via `fetcher.reset()`) or on successful mutation
 * (server responds without `shouldConfirm`).
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const {
    title,
    desc,
    children,
    confirmText,
    cancelBtnText,
    destructive,
    fetcher,
    action,
    fields,
  } = props

  const formId = useId()
  const open = fetcher.data?.shouldConfirm === true
  const isSubmitting = fetcher.state !== 'idle'
  const formErrors = fetcher.data?.lastResult?.error?.['']

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) fetcher.reset()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{desc}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {fields?.(formId)}
        {formErrors && formErrors.length > 0 && (
          <p className="text-destructive text-sm">{formErrors.join(', ')}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={fetcher.state === 'submitting'}>
            {cancelBtnText ?? m.confirm_cancel()}
          </AlertDialogCancel>
          <fetcher.Form id={formId} method="POST" action={action}>
            {children}
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              loading={isSubmitting}
            >
              {confirmText ?? m.confirm_continue()}
            </Button>
          </fetcher.Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
