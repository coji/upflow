import * as TooltipPrimitive from '@ui-sdk/react/tooltip'
import type * as React from 'react'

import { cn } from '~/app/libs/utils'

function Tooltip({
  delay = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Tooltip>) {
  return <TooltipPrimitive.Tooltip delay={delay} {...props} />
}

function TooltipTrigger(
  props: React.ComponentProps<typeof TooltipPrimitive.TooltipTrigger>,
) {
  return <TooltipPrimitive.TooltipTrigger {...props} />
}

function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof TooltipPrimitive.TooltipContent>,
  'children'
> & { children?: React.ReactNode }) {
  return (
    <TooltipPrimitive.TooltipContent
      sideOffset={sideOffset}
      className={cn(
        'bg-foreground text-background data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-closed:fill-mode-forwards motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none w-fit origin-(--transform-origin) overflow-visible rounded-md px-3 py-1.5 text-xs text-balance',
        className,
      )}
      {...props}
    >
      {children}
      <TooltipPrimitive.TooltipArrow className="bg-foreground size-2.5 rotate-45 rounded-[2px] data-[side=bottom]:top-0 data-[side=bottom]:-translate-y-1/2 data-[side=left]:right-0 data-[side=left]:translate-x-1/2 data-[side=right]:left-0 data-[side=right]:-translate-x-1/2 data-[side=top]:bottom-0 data-[side=top]:translate-y-1/2" />
    </TooltipPrimitive.TooltipContent>
  )
}

export { Tooltip, TooltipContent, TooltipTrigger }
