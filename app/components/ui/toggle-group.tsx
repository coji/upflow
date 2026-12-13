import { cva, type VariantProps } from 'class-variance-authority'
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import * as React from 'react'

import { cn } from '~/app/libs/utils'

const toggleVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,box-shadow] outline-hidden hover:bg-muted hover:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-checked:bg-accent data-checked:text-accent-foreground dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline:
          'border border-input bg-transparent shadow-xs hover:bg-accent hover:text-accent-foreground',
      },
      size: {
        default: 'h-9 min-w-9 px-2',
        sm: 'h-8 min-w-8 px-1.5',
        lg: 'h-10 min-w-10 px-2.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number
  }
>({
  size: 'default',
  variant: 'default',
  spacing: 0,
})

/** One choice from a few, as a radio group (ui-sdk SegmentedControl). */
function ToggleGroup({
  className,
  variant,
  size,
  spacing = 0,
  children,
  onValueChange,
  ...props
}: Omit<
  React.ComponentProps<typeof SegmentedControl<string>>,
  'onValueChange' | 'children'
> &
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    children?: React.ReactNode
    onValueChange?: (value: string) => void
  }) {
  return (
    <SegmentedControl<string>
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={{ '--gap': spacing } as React.CSSProperties}
      className={cn(
        'group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-md data-[spacing=default]:data-[variant=outline]:shadow-xs',
        className,
      )}
      onValueChange={(value) => {
        if (value != null) onValueChange?.(value)
      }}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size, spacing }}>
        {children}
      </ToggleGroupContext.Provider>
    </SegmentedControl>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: Omit<React.ComponentProps<typeof SegmentedControlItem>, 'children'> &
  VariantProps<typeof toggleVariants> & { children?: React.ReactNode }) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <SegmentedControlItem
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        'w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10',
        'data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l',
        className,
      )}
      {...props}
    >
      {children}
    </SegmentedControlItem>
  )
}

export { ToggleGroup, ToggleGroupItem }
