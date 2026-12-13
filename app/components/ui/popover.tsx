import {
  PopoverArrow as PopoverArrowPrimitive,
  PopoverContent as PopoverContentPrimitive,
  Popover as PopoverPrimitive,
  PopoverTrigger as PopoverTriggerPrimitive,
} from '@ui-sdk/react/popover'
import type * as React from 'react'

import { cn } from '~/app/libs/utils'

function Popover(props: React.ComponentProps<typeof PopoverPrimitive>) {
  return <PopoverPrimitive {...props} />
}

function PopoverTrigger(
  props: React.ComponentProps<typeof PopoverTriggerPrimitive>,
) {
  return <PopoverTriggerPrimitive {...props} />
}

function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof PopoverContentPrimitive>) {
  return (
    <PopoverContentPrimitive
      align={align}
      sideOffset={sideOffset}
      className={cn(
        'bg-popover text-popover-foreground data-starting-style:opacity-0 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-closed:fill-mode-forwards w-72 origin-(--transform-origin) overflow-visible rounded-md border p-4 shadow-md outline-hidden motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none',
        className,
      )}
      {...props}
    />
  )
}

function PopoverArrow({
  className,
  ...props
}: React.ComponentProps<typeof PopoverArrowPrimitive>) {
  return (
    <PopoverArrowPrimitive
      className={cn(
        'bg-popover border-border size-2.5 rotate-45 data-[side=bottom]:top-0 data-[side=bottom]:-translate-y-1/2 data-[side=left]:right-0 data-[side=left]:translate-x-1/2 data-[side=right]:left-0 data-[side=right]:-translate-x-1/2 data-[side=top]:bottom-0 data-[side=top]:translate-y-1/2 data-[side=bottom]:border-t data-[side=bottom]:border-l data-[side=left]:border-t data-[side=left]:border-r data-[side=right]:border-b data-[side=right]:border-l data-[side=top]:border-r data-[side=top]:border-b',
        className,
      )}
      {...props}
    />
  )
}

export { Popover, PopoverArrow, PopoverContent, PopoverTrigger }
