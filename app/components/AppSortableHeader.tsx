import type { Column, RowData } from '@tanstack/react-table'
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react'
import { match } from 'ts-pattern'

import type { AppTableFeatures } from '~/app/components/table-features'
import { cn } from '~/app/libs/utils'

interface AppSortableHeaderProps<TData extends RowData> {
  column: Column<AppTableFeatures, TData>
  title: string
  className?: string
}

/**
 * A real button inside the header cell, so the column sorts from the keyboard too.
 * The cell itself carries `aria-sort` (set by AppDataTable). The neutral arrows stay
 * visible at rest so a sortable column looks sortable before anyone clicks it.
 */
export const AppSortableHeader = <TData extends RowData>({
  column,
  title,
  className,
}: AppSortableHeaderProps<TData>) => {
  const sorted = column.getIsSorted()
  const handleSort = () => {
    match(sorted)
      .with(false, () => column.toggleSorting(false))
      .with('asc', () => column.toggleSorting(true))
      .with('desc', () => column.clearSorting())
      .exhaustive()
  }
  const Icon =
    sorted === 'asc'
      ? ArrowUpIcon
      : sorted === 'desc'
        ? ArrowDownIcon
        : ArrowUpDownIcon

  return (
    <button
      type="button"
      onClick={handleSort}
      className={cn(
        'hover:text-foreground focus-visible:ring-ring/50 -mx-2 inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 whitespace-nowrap outline-none select-none focus-visible:ring-3',
        className,
      )}
    >
      {title}
      <Icon
        aria-hidden
        className={cn('size-3.5', sorted ? 'opacity-100' : 'opacity-40')}
      />
    </button>
  )
}
