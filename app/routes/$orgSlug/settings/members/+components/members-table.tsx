import {
  type ColumnDef,
  type RowData,
  type ColumnVisibilityState,
  useTable,
} from '@tanstack/react-table'
import { useState } from 'react'
import {
  appTableFeatures,
  type AppTableFeatures,
} from '~/app/components/table-features'
import { ResponsiveDataTable } from '~/app/components/responsive-data-table'
import type { MemberRow } from '../queries.server'
import {
  DataTablePagination,
  type PaginationProps,
} from './data-table-pagination'
import { DataTableToolbar } from './data-table-toolbar'
import type { MemberRole } from '~/app/libs/member-role'
import { m } from '~/app/paraglide/messages'

declare module '@tanstack/react-table' {
  interface TableMeta<TFeatures, TData extends RowData> {
    currentMembershipId?: string
    currentMemberRole?: MemberRole
  }
}

interface DataTableProps {
  columns: ColumnDef<AppTableFeatures, MemberRow, any>[]
  data: MemberRow[]
  pagination: PaginationProps
  currentMembershipId: string
  currentMemberRole: MemberRole
}

export function MembersTable({
  columns,
  data,
  pagination,
  currentMembershipId,
  currentMemberRole,
}: DataTableProps) {
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>({})

  const table = useTable({
    features: appTableFeatures,
    data,
    columns,
    getRowId: (row) => row.id,
    state: {
      columnVisibility,
    },
    onColumnVisibilityChange: setColumnVisibility,
    meta: { currentMembershipId, currentMemberRole },
  })

  return (
    <div className="space-y-4">
      <DataTableToolbar />
      <ResponsiveDataTable
        table={table}
        card={{
          title: ['name'],
          actions: 'actions',
          details: ['email', 'role', 'createdAt'],
        }}
        emptyMessage={m.table_no_results()}
      />
      <DataTablePagination pagination={pagination} />
    </div>
  )
}
