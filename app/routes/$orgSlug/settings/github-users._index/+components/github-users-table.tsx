import {
  type ColumnDef,
  type RowData,
  type ColumnVisibilityState,
  useTable,
} from '@tanstack/react-table'
import { useState } from 'react'
import { ResponsiveDataTable } from '~/app/components/responsive-data-table'
import {
  appTableFeatures,
  type AppTableFeatures,
} from '~/app/components/table-features'
import type { GithubUserRow } from '../queries.server'
import {
  DataTablePagination,
  type PaginationProps,
} from './data-table-pagination'
import { DataTableToolbar } from './data-table-toolbar'
import { m } from '~/app/paraglide/messages'

declare module '@tanstack/react-table' {
  interface TableMeta<TFeatures, TData extends RowData> {
    currentGithubLogin?: string | null
  }
}

interface DataTableProps {
  columns: ColumnDef<AppTableFeatures, GithubUserRow, any>[]
  data: GithubUserRow[]
  pagination: PaginationProps
  currentGithubLogin: string | null
}

export function GithubUsersTable({
  columns,
  data,
  pagination,
  currentGithubLogin,
}: DataTableProps) {
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>({})

  const table = useTable({
    features: appTableFeatures,
    data,
    columns,
    getRowId: (row) => row.login,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    meta: { currentGithubLogin },
  })

  return (
    <div className="space-y-4">
      <DataTableToolbar table={table} />
      <ResponsiveDataTable
        table={table}
        card={{
          title: ['login'],
          actions: 'actions',
          details: [
            'displayName',
            'type',
            'isActive',
            'teams',
            'lastActivityAt',
          ],
        }}
        emptyMessage={m.table_no_results()}
      />
      <DataTablePagination pagination={pagination} />
    </div>
  )
}
