import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from 'lucide-react'
import { Button } from '~/app/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import { m } from '~/app/paraglide/messages'

export interface PaginationProps {
  currentPage: number
  pageSize: number
  totalPages: number
  totalItems: number
}

export const PAGINATION_PER_PAGE_ITEMS = ['10', '20', '30', '40', '50'] as const

/**
 * 一覧表の下のページ送り。件数の文言 (`totalLabel`) とページの変え方
 * (`onChange`) は表ごとに渡す。
 */
export function DataTablePagination({
  pagination: { currentPage, pageSize, totalPages, totalItems },
  totalLabel,
  onChange,
}: {
  pagination: PaginationProps
  totalLabel: string
  onChange: (update: { page?: number; per_page?: number }) => void
}) {
  const isFirst = currentPage <= 1
  const isLast = currentPage >= totalPages || totalPages <= 1

  return (
    <div className="flex items-center justify-between overflow-auto px-2">
      <div className="text-muted-foreground hidden flex-1 text-sm sm:block">
        {totalLabel}
      </div>
      <div className="flex items-center sm:space-x-6 lg:space-x-8">
        <div className="flex items-center space-x-2">
          <p className="hidden text-sm font-medium sm:block">
            {m.table_rows_per_page()}
          </p>
          <Select
            defaultValue={`${pageSize}`}
            onValueChange={(value) => {
              const newPerPage = Number(value)
              const newTotalPages = Math.ceil(totalItems / newPerPage)
              onChange({
                per_page: newPerPage,
                ...(currentPage > newTotalPages ? { page: newTotalPages } : {}),
              })
            }}
          >
            <SelectTrigger className="h-8 w-17.5">
              <SelectValue placeholder={`${pageSize}`} />
            </SelectTrigger>
            <SelectContent side="top">
              {PAGINATION_PER_PAGE_ITEMS.map((size) => (
                <SelectItem key={size} value={size}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex w-25 items-center justify-center text-sm font-medium">
          {m.table_page_of({ page: currentPage, total: totalPages })}
        </div>
        <div className="flex items-center space-x-2">
          <Button
            type="button"
            variant="outline"
            className="hidden h-8 w-8 p-0 lg:flex"
            onClick={() => onChange({ page: 1 })}
            disabled={isFirst}
          >
            <span className="sr-only">{m.table_first_page()}</span>
            <ChevronsLeftIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8 w-8 p-0"
            onClick={() => onChange({ page: currentPage - 1 })}
            disabled={isFirst}
          >
            <span className="sr-only">{m.table_previous_page()}</span>
            <ChevronLeftIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8 w-8 p-0"
            onClick={() => onChange({ page: currentPage + 1 })}
            disabled={isLast}
          >
            <span className="sr-only">{m.table_next_page()}</span>
            <ChevronRightIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="hidden h-8 w-8 p-0 lg:flex"
            onClick={() => onChange({ page: totalPages })}
            disabled={isLast}
          >
            <span className="sr-only">{m.table_last_page()}</span>
            <ChevronsRightIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
