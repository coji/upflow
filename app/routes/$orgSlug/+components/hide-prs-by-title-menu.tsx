import type { ColumnDef, RowData } from '@tanstack/react-table'
import { MoreHorizontalIcon } from 'lucide-react'
import { createContext, useContext } from 'react'
import { Button } from '~/app/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/app/components/ui/dropdown-menu'
import { cn } from '~/app/libs/utils'
import type { AppTableFeatures } from '~/app/components/table-features'
import { m } from '~/app/paraglide/messages'

export const PRHideByTitleFilterContext = createContext<
  ((title: string) => void) | null
>(null)

export function HidePRsByTitleMenu({
  title,
  className,
}: {
  title: string
  className?: string
}) {
  const onHideByTitle = useContext(PRHideByTitleFilterContext)
  if (!onHideByTitle) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={cn(
              'relative size-5 after:absolute after:-inset-0.5',
              className,
            )}
          />
        }
        aria-label={m.pr_more_actions()}
      >
        <MoreHorizontalIcon size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onHideByTitle(title)}>
          {m.pr_hide_by_title_menu()}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function hidePrActionsColumn<T extends RowData>(
  isAdmin: boolean,
  getTitle: (row: T) => string | null | undefined,
): ColumnDef<AppTableFeatures, T, any>[] {
  if (!isAdmin) return []
  return [
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const title = getTitle(row.original)
        return title ? <HidePRsByTitleMenu title={title} /> : null
      },
      enableHiding: false,
      enableSorting: false,
    },
  ]
}
