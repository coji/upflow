import {
  type ColumnDef,
  type RowData,
  type RowSelectionState,
  type ColumnVisibilityState,
  useTable,
} from '@tanstack/react-table'
import { useState } from 'react'
import { ResponsiveDataTable } from '~/app/components/responsive-data-table'
import {
  appTableFeatures,
  type AppTableFeatures,
} from '~/app/components/table-features'
import type { TeamRow } from '~/app/services/team-queries.server'
import type { RepositoryRow } from '../queries.server'
import { DataTableFloatingBar } from './data-table-floating-bar'
import {
  DataTablePagination,
  type PaginationProps,
} from './data-table-pagination'
import { DataTableToolbar } from './data-table-toolbar'
import { m } from '~/app/paraglide/messages'

interface DataTableProps {
  columns: ColumnDef<AppTableFeatures, RepositoryRow, any>[]
  data: RepositoryRow[]
  pagination: PaginationProps
  teams: TeamRow[]
  orgSlug: string
}

export function RepoTable({
  columns,
  data,
  pagination,
  teams,
  orgSlug,
}: DataTableProps) {
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>({})
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})

  const table = useTable({
    features: appTableFeatures,
    data,
    columns,
    getRowId: (row) => row.id,
    state: { columnVisibility, rowSelection },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: true,
  })

  return (
    <div className="space-y-4">
      <DataTableToolbar teams={teams} orgSlug={orgSlug} />
      <ResponsiveDataTable
        table={table}
        card={{
          title: ['select', 'repo'],
          actions: 'actions',
          details: ['teamName', 'releaseStreams'],
        }}
        emptyMessage={m.table_no_results()}
      />
      <DataTablePagination pagination={pagination} />
      <DataTableFloatingBar table={table} teams={teams} />
    </div>
  )
}
