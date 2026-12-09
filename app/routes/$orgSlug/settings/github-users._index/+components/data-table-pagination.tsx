import {
  DataTablePagination as SharedDataTablePagination,
  type PaginationProps,
} from '~/app/components/data-table-pagination'
import { m } from '~/app/paraglide/messages'
import { useDataTableState } from '../+hooks/use-data-table-state'

export type { PaginationProps }

export function DataTablePagination({
  pagination,
}: {
  pagination: PaginationProps
}) {
  const { updatePagination } = useDataTableState()
  return (
    <SharedDataTablePagination
      pagination={pagination}
      totalLabel={m.gh_users_total_items({ count: pagination.totalItems })}
      onChange={updatePagination}
    />
  )
}
