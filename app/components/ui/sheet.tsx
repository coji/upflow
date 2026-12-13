import * as DialogPrimitive from '@ui-sdk/react/dialog'
import { XIcon } from 'lucide-react'
import type * as React from 'react'

import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'

function Sheet(props: React.ComponentProps<typeof DialogPrimitive.Dialog>) {
  return <DialogPrimitive.Dialog {...props} />
}

function SheetTrigger(
  props: React.ComponentProps<typeof DialogPrimitive.DialogTrigger>,
) {
  return <DialogPrimitive.DialogTrigger {...props} />
}

function SheetClose(
  props: React.ComponentProps<typeof DialogPrimitive.DialogClose>,
) {
  return <DialogPrimitive.DialogClose {...props} />
}

const motion =
  'motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none'

function SheetContent({
  className,
  children,
  side = 'right',
  showCloseButton = true,
  ...props
}: Omit<
  React.ComponentProps<typeof DialogPrimitive.DialogContent>,
  'children'
> & {
  children?: React.ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  showCloseButton?: boolean
}) {
  return (
    <>
      <DialogPrimitive.DialogBackdrop
        className={cn(
          'data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards fixed inset-0 bg-black/50',
          motion,
        )}
      />
      <DialogPrimitive.DialogContent
        data-side={side}
        className={cn(
          'bg-background data-open:animate-in data-closed:animate-out data-closed:fill-mode-forwards fixed m-0 flex max-h-none max-w-none flex-col gap-4 p-0 shadow-lg transition ease-in-out outline-hidden data-closed:duration-300 data-open:duration-500',
          motion,
          side === 'right' &&
            'data-closed:slide-out-to-right data-open:slide-in-from-right inset-y-0 right-0 left-auto h-full w-3/4 border-l sm:max-w-sm',
          side === 'left' &&
            'data-closed:slide-out-to-left data-open:slide-in-from-left inset-y-0 right-auto left-0 h-full w-3/4 border-r sm:max-w-sm',
          side === 'top' &&
            'data-closed:slide-out-to-top data-open:slide-in-from-top inset-x-0 top-0 bottom-auto h-auto w-full border-b',
          side === 'bottom' &&
            'data-closed:slide-out-to-bottom data-open:slide-in-from-bottom inset-x-0 top-auto bottom-0 h-auto w-full border-t',
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.DialogClose className="ring-offset-background focus-visible:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none">
            <XIcon className="size-4" />
            <span className="sr-only">{m.ui_close()}</span>
          </DialogPrimitive.DialogClose>
        )}
      </DialogPrimitive.DialogContent>
    </>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1.5 p-4', className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('mt-auto flex flex-col gap-2 p-4', className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogTitle>) {
  return (
    <DialogPrimitive.DialogTitle
      className={cn('text-foreground font-semibold', className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogDescription>) {
  return (
    <DialogPrimitive.DialogDescription
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
}
