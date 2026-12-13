import { logger } from '~/app/libs/logger'

// Error classification and cursor pagination for GitHub GraphQL calls.

export function getErrorStatus(error: unknown): number | null {
  return error && typeof error === 'object' && 'status' in error
    ? (error as { status: number }).status
    : null
}

export function isTransientError(error: unknown): boolean {
  const status = getErrorStatus(error)
  return status === 502 || status === 504
}

function getPartialData<T>(error: unknown): T | null {
  if (
    error &&
    typeof error === 'object' &&
    'data' in error &&
    error.data != null
  ) {
    return error.data as T
  }
  return null
}

function handleGraphQLError<T>(
  error: unknown,
  pageSize: { value: number },
  minPageSize: number,
  label: string,
): { action: 'retry' } | { action: 'use'; data: T } {
  if (isTransientError(error) && pageSize.value > minPageSize) {
    pageSize.value = Math.max(minPageSize, Math.floor(pageSize.value / 2))
    logger.warn(
      `${label}: GitHub API timeout (${getErrorStatus(error)}), reducing page size to ${pageSize.value}`,
    )
    return { action: 'retry' }
  }

  const partialData = getPartialData<T>(error)
  if (partialData != null) {
    const repo =
      partialData &&
      typeof partialData === 'object' &&
      'repository' in partialData
        ? (partialData as { repository: unknown }).repository
        : undefined
    if (!repo && pageSize.value > minPageSize) {
      pageSize.value = Math.max(minPageSize, Math.floor(pageSize.value / 2))
      logger.warn(
        `${label}: partial error with null repository, reducing page size to ${pageSize.value}`,
      )
      return { action: 'retry' }
    }
    logger.warn(
      `${label}: GraphQL partial error`,
      error && typeof error === 'object' && 'errors' in error
        ? JSON.stringify((error as { errors: unknown }).errors)
        : '',
    )
    return { action: 'use', data: partialData }
  }

  throw error
}

interface PageInfo {
  hasNextPage: boolean
  endCursor?: string | null
}

export class GraphQLResourceMissingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GraphQLResourceMissingError'
  }
}

export const repositoryMissing = (r: unknown): boolean =>
  r != null &&
  typeof r === 'object' &&
  'repository' in r &&
  (r as { repository: unknown }).repository == null

interface PaginateOptions<TNode, TResult = unknown> {
  initialPageSize?: number
  minPageSize?: number
  label?: string
  shouldStop?: (node: TNode) => boolean
  isResourceMissing?: (result: TResult) => boolean
}

export async function paginateGraphQL<TResult, TNode, TItem>(
  graphqlFn: (variables: Record<string, unknown>) => Promise<TResult>,
  extractConnection: (
    result: TResult,
  ) => { nodes: (TNode | null)[] | null; pageInfo: PageInfo } | null,
  processNode: (node: TNode) => TItem | null,
  options: PaginateOptions<TNode, TResult> = {},
): Promise<TItem[]> {
  const { items } = await paginateGraphQLWithStatus(
    graphqlFn,
    extractConnection,
    processNode,
    options,
  )
  return items
}

export async function paginateGraphQLWithStatus<TResult, TNode, TItem>(
  graphqlFn: (variables: Record<string, unknown>) => Promise<TResult>,
  extractConnection: (
    result: TResult,
  ) => { nodes: (TNode | null)[] | null; pageInfo: PageInfo } | null,
  processNode: (node: TNode) => TItem | null,
  options: PaginateOptions<TNode, TResult> = {},
): Promise<{ items: TItem[]; complete: boolean }> {
  const {
    initialPageSize = 100,
    minPageSize,
    label = 'paginateGraphQL',
    shouldStop,
    isResourceMissing,
  } = options
  const items: TItem[] = []
  let complete = true
  let cursor: string | null = null
  let hasNextPage = true
  const pageSizeRef = { value: initialPageSize }
  const rereadCursors = new Set<string | null>()

  while (hasNextPage) {
    let result: TResult
    const variables = { cursor, first: pageSizeRef.value }

    if (minPageSize != null) {
      try {
        result = await graphqlFn(variables)
      } catch (error: unknown) {
        const handled = handleGraphQLError<TResult>(
          error,
          pageSizeRef,
          minPageSize,
          label,
        )
        if (handled.action === 'retry') continue
        if (!rereadCursors.has(cursor)) {
          rereadCursors.add(cursor)
          logger.warn(`${label}: partial error, reading the page again`)
          continue
        }
        result = handled.data
        complete = false
      }
    } else {
      result = await graphqlFn(variables)
    }

    if (isResourceMissing?.(result)) {
      throw new GraphQLResourceMissingError(
        `${label}: resource not found (cursor: ${cursor})`,
      )
    }

    const connection = extractConnection(result)
    const nodes = connection?.nodes
    if (!nodes) {
      if (minPageSize != null && pageSizeRef.value > minPageSize) {
        pageSizeRef.value = Math.max(
          minPageSize,
          Math.floor(pageSizeRef.value / 2),
        )
        logger.warn(
          `${label}: empty response, reducing page size to ${pageSizeRef.value}`,
        )
        continue
      }
      if (minPageSize != null) {
        throw new Error(
          `${label}: empty response at min page size ${pageSizeRef.value} (cursor: ${cursor})`,
        )
      }
      complete = false
      break
    }

    let stopped = false
    for (const node of nodes) {
      if (!node) {
        complete = false
        continue
      }
      if (shouldStop?.(node)) {
        stopped = true
        break
      }
      const item = processNode(node)
      if (item != null) items.push(item)
    }

    if (stopped) break
    hasNextPage = connection.pageInfo.hasNextPage
    cursor = connection.pageInfo.endCursor ?? null
  }

  return { items, complete }
}
