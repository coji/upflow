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

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
      error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY')
  )
}
