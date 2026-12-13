import * as ProgressPrimitive from '@ui-sdk/react/progress'
import type * as React from 'react'

import { cn } from '~/app/libs/utils'

function Progress({
  className,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Progress>) {
  return (
    <ProgressPrimitive.Progress className={cn('w-full', className)} {...props}>
      <ProgressPrimitive.ProgressTrack className="bg-primary/20 relative h-2 w-full overflow-hidden rounded-full">
        <ProgressPrimitive.ProgressIndicator className="bg-primary h-full transition-all" />
      </ProgressPrimitive.ProgressTrack>
    </ProgressPrimitive.Progress>
  )
}

export { Progress }
