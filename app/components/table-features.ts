import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  type RowData,
} from '@tanstack/react-table'

export const appTableFeatures = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
})

export type AppTableFeatures = typeof appTableFeatures

export function createAppColumnHelper<TData extends RowData>() {
  return createColumnHelper<AppTableFeatures, TData>()
}

declare module '@tanstack/react-table' {
  interface ColumnMeta<TFeatures, TData extends RowData, TValue> {
    /** Extra classes for the column's header and cells */
    className?: string
    /** Column name in the "Columns" menu, when the header is not a string */
    label?: string
  }
}
