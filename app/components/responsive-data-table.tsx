import {
  type Cell,
  type Row,
  type RowData,
  type Table as TanstackTable,
  flexRender,
} from '@tanstack/react-table'
import { Fragment } from 'react'
import type { AppTableFeatures } from '~/app/components/table-features'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'

/**
 * Where each column goes when a row is drawn as a card on phones. Cells are
 * the table's own cell renderers, so the card and the row never drift.
 */
export interface DataTableCardLayout {
  /** Columns on the card's first line, such as a checkbox and the name */
  title: readonly string[]
  /** The column at the top right, such as the row's ⋯ menu */
  actions?: string
  /** Columns below, each as its label (`meta.label`) and value */
  details: readonly string[]
}

const cellIn = <TData extends RowData>(
  row: Row<AppTableFeatures, TData>,
  columnId: string,
) =>
  row.getVisibleCells().find((cell) => cell.column.id === columnId) as
    | Cell<AppTableFeatures, TData, unknown>
    | undefined

const renderCell = <TData extends RowData>(
  cell: Cell<AppTableFeatures, TData, unknown> | undefined,
) => (cell ? flexRender(cell.column.columnDef.cell, cell.getContext()) : null)

/**
 * A settings table that stacks each row into a card below `sm`, instead of
 * scrolling sideways under a pinned action column.
 */
export function ResponsiveDataTable<TData extends RowData>({
  table,
  card,
  emptyMessage,
}: {
  table: TanstackTable<AppTableFeatures, TData>
  card: DataTableCardLayout
  emptyMessage: string
}) {
  const rows = table.getRowModel().rows
  const columnCount = table.getVisibleLeafColumns().length

  return (
    <>
      <ul className="divide-y rounded-md border sm:hidden">
        {rows.length === 0 && (
          <li className="text-muted-foreground p-6 text-center text-sm">
            {emptyMessage}
          </li>
        )}
        {rows.map((row) => (
          <li
            key={row.id}
            data-state={row.getIsSelected() ? 'selected' : undefined}
            className="data-[state=selected]:bg-muted space-y-2 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {card.title.map((id) => (
                  <Fragment key={id}>{renderCell(cellIn(row, id))}</Fragment>
                ))}
              </div>
              {card.actions && renderCell(cellIn(row, card.actions))}
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-sm">
              {card.details.map((id) => {
                const cell = cellIn(row, id)
                if (!cell) return null
                return (
                  <Fragment key={id}>
                    <dt className="text-muted-foreground text-xs">
                      {cell.column.columnDef.meta?.label ?? id}
                    </dt>
                    <dd className="min-w-0">{renderCell(cell)}</dd>
                  </Fragment>
                )
              })}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden rounded-md border sm:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="group/row">
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    className={header.column.columnDef.meta?.className}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="group/row"
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cell.column.columnDef.meta?.className}
                    >
                      {renderCell(cell)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columnCount} className="h-24 text-center">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
