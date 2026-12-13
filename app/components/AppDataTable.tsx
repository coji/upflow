import {
  flexRender,
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type RowData,
  type SortingState,
} from '@tanstack/react-table'
import React from 'react'

import { AppDataTableViewOptions } from '~/app/components/AppDataTableViewOption'
import {
  appTableFeatures,
  type AppTableFeatures,
} from '~/app/components/table-features'
import {
  HStack,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui'
import { m } from '~/app/paraglide/messages'

interface AppDataTableProps<TData extends RowData, TValue> {
  title?: React.ReactNode
  columns: ColumnDef<AppTableFeatures, TData, any>[]
  data: TData[]
  optionsChildren?: React.ReactNode
  children?: React.ReactNode
  getRowId?: (row: TData) => string
  /**
   * Renders one row as a card on phones, where the table's columns do not
   * fit. Without it the table scrolls sideways on phones too.
   */
  renderCard?: (row: TData) => React.ReactNode
}

/**
 * Reorder rows according to a saved order snapshot.
 * Rows whose id is not in the snapshot are appended at the end.
 */
export function reorderRows<T extends { id: string }>(
  rows: T[],
  orderedIds: string[],
): T[] {
  const idToIndex = new Map(orderedIds.map((id, i) => [id, i]))
  const known: T[] = []
  const unknown: T[] = []
  for (const row of rows) {
    if (idToIndex.has(row.id)) {
      known.push(row)
    } else {
      unknown.push(row)
    }
  }
  known.sort((a, b) => (idToIndex.get(a.id) ?? 0) - (idToIndex.get(b.id) ?? 0))
  return [...known, ...unknown]
}

export function AppDataTable<TData extends RowData, TValue>({
  title,
  columns,
  data,
  optionsChildren,
  children,
  getRowId,
  renderCard,
}: AppDataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnVisibility, setColumnVisibility] =
    React.useState<ColumnVisibilityState>(
      Object.fromEntries(
        columns
          .filter(
            (column) =>
              'accessorKey' in column && column.enableHiding !== false,
          )
          .map((column) => [
            column.id ?? ('accessorKey' in column ? column.accessorKey : ''),
            false,
          ]),
      ),
    )
  const table = useTable({
    features: appTableFeatures,
    data,
    columns,
    getRowId,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    state: { sorting, columnVisibility },
  })

  const sortedRows = table.getSortedRowModel().rows
  const [orderSnapshot, setOrderSnapshot] = React.useState<string[]>(() =>
    sortedRows.map((r) => r.id),
  )

  const prevSortingRef = React.useRef(sorting)
  React.useEffect(() => {
    if (prevSortingRef.current !== sorting) {
      prevSortingRef.current = sorting
      setOrderSnapshot(sortedRows.map((r) => r.id))
    }
  }, [sorting, sortedRows])

  const displayRows = React.useMemo(
    () =>
      getRowId != null ? reorderRows(sortedRows, orderSnapshot) : sortedRows,
    [getRowId, sortedRows, orderSnapshot],
  )

  return (
    <Stack>
      <HStack>
        <div>{title}</div>
        <div className="flex-1" />
        <AppDataTableViewOptions table={table}>
          {optionsChildren}
        </AppDataTableViewOptions>
      </HStack>
      {children}
      {renderCard && (
        <ul className="divide-y rounded-md border sm:hidden">
          {displayRows.length ? (
            displayRows.map((row) => (
              <li key={row.id} className="p-3">
                {renderCard(row.original)}
              </li>
            ))
          ) : (
            <li className="text-muted-foreground p-6 text-center text-sm">
              {m.table_no_results()}
            </li>
          )}
        </ul>
      )}
      <div
        className={
          renderCard ? 'hidden rounded-md border sm:block' : 'rounded-md border'
        }
      >
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        header.column.getIsSorted() === 'asc'
                          ? 'ascending'
                          : header.column.getIsSorted() === 'desc'
                            ? 'descending'
                            : undefined
                      }
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {displayRows.length ? (
              displayRows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? 'selected' : null}
                  className="group"
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  {m.table_no_results()}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </Stack>
  )
}
