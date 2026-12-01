export function hasFetcherError(fetcher: {
  state: string
  data: unknown
}): boolean {
  return (
    fetcher.state === 'idle' &&
    fetcher.data != null &&
    typeof fetcher.data === 'object' &&
    (fetcher.data as Record<string, unknown>).ok !== true
  )
}
