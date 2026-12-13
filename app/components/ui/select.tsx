import * as SelectPrimitive from '@ui-sdk/react/select'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import type * as React from 'react'

import { cn } from '~/app/libs/utils'

/** A single-choice select whose values are strings. */
function Select({
  onValueChange,
  ...props
}: Omit<
  SelectPrimitive.SelectProps<string, false>,
  'onValueChange' | 'multiple' | 'value' | 'defaultValue'
> & {
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string) => void
}) {
  return (
    <SelectPrimitive.Select<string, false>
      {...props}
      multiple={false}
      onValueChange={(value) => {
        if (value != null) onValueChange?.(value)
      }}
    />
  )
}

function SelectValue(
  props: React.ComponentProps<typeof SelectPrimitive.SelectValue>,
) {
  return <SelectPrimitive.SelectValue {...props} />
}

function SelectValueIcon(
  props: React.ComponentProps<typeof SelectPrimitive.SelectValueIcon>,
) {
  return <SelectPrimitive.SelectValueIcon {...props} />
}

function SelectTrigger({
  className,
  size = 'default',
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof SelectPrimitive.SelectTrigger>,
  'children'
> & {
  children?: React.ReactNode
  size?: 'sm' | 'default'
}) {
  return (
    <SelectPrimitive.SelectTrigger
      data-size={size}
      className={cn(
        "border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg:not([class*='text-'])]:text-muted-foreground flex w-fit items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs outline-hidden transition-[color,box-shadow] focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon aria-hidden="true" className="size-4 opacity-50" />
    </SelectPrimitive.SelectTrigger>
  )
}

function SelectContent({
  className,
  sideOffset = 4,
  alignItemWithTrigger = true,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectContent>) {
  return (
    <SelectPrimitive.SelectContent
      sideOffset={sideOffset}
      alignItemWithTrigger={alignItemWithTrigger}
      className={cn(
        'bg-popover text-popover-foreground data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-closed:fill-mode-forwards max-h-(--available-height) w-(--anchor-width) min-w-[8rem] origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md border p-1 shadow-md motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none',
        className,
      )}
      {...props}
    />
  )
}

// UI SDK takes an item's label (accessible name, typeahead, the trigger's
// text) from string content only. JSX like {owner}/{repo} is an array, so it
// is joined into one string here; any other content needs an explicit label.
function SelectItem({
  className,
  children,
  label,
  icon,
  ...props
}: Omit<React.ComponentProps<typeof SelectPrimitive.SelectItem>, 'children'> & {
  children?: React.ReactNode
  /** Shown before the text, and in the trigger's SelectValueIcon. */
  icon?: React.ReactNode
}) {
  const text = Array.isArray(children)
    ? children.every((c) => typeof c === 'string' || typeof c === 'number')
      ? children.join('')
      : null
    : typeof children === 'string' || typeof children === 'number'
      ? String(children)
      : null
  return (
    <SelectPrimitive.SelectItem
      className={cn(
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      label={label ?? text ?? undefined}
      {...props}
    >
      {icon && (
        <SelectPrimitive.SelectItemIcon>{icon}</SelectPrimitive.SelectItemIcon>
      )}
      <SelectPrimitive.SelectItemText>
        {text ?? children}
      </SelectPrimitive.SelectItemText>
      <SelectPrimitive.SelectItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
        <CheckIcon className="text-muted-foreground size-4" />
      </SelectPrimitive.SelectItemIndicator>
    </SelectPrimitive.SelectItem>
  )
}

function SelectGroup({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectGroup>) {
  return <SelectPrimitive.SelectGroup className={className} {...props} />
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectValueIcon,
}
