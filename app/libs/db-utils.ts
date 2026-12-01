export function escapeLike(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&')
}

export function calcPagination(
  totalItems: number,
  currentPage: number,
  pageSize: number,
) {
  const totalPages = Math.ceil(totalItems / pageSize) || 1
  return {
    currentPage: Math.min(currentPage, totalPages),
    pageSize,
    totalPages,
    totalItems,
  }
}
