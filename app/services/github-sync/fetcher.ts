import { print } from 'graphql'
import type { Octokit } from 'octokit'
import dayjs from '~/app/libs/dayjs'
import { logger } from '~/app/libs/logger'
import { graphql, type ResultOf } from './graphql'
import type { TagRangeCommits } from './types'
import type {
  ShapedGitHubCommit,
  ShapedGitHubIssueComment,
  ShapedGitHubPullRequest,
  ShapedGitHubPullRequestWithDetails,
  ShapedGitHubReview,
  ShapedGitHubReviewComment,
  ShapedGitHubTag,
  ShapedTimelineItem,
} from './model'

const GetPullRequestsQuery = graphql(`
  query GetPullRequests(
    $owner: String!
    $repo: String!
    $cursor: String
    $first: Int = 100
  ) {
    repository(owner: $owner, name: $repo) {
      pullRequests(
        first: $first
        after: $cursor
        orderBy: { field: CREATED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          databaseId
          number
          state
          title
          body
          url
          isDraft
          createdAt
          updatedAt
          mergedAt
          closedAt
          additions
          deletions
          changedFiles
          headRefName
          baseRefName
          mergeCommit {
            oid
          }
          author {
            __typename
            login
          }
          assignees(first: 100) {
            nodes {
              login
            }
          }
          reviewRequests(first: 100) {
            nodes {
              requestedReviewer {
                __typename
                ... on User {
                  login
                }
                ... on Bot {
                  login
                }
                ... on Mannequin {
                  login
                }
              }
            }
          }
        }
      }
    }
  }
`)

const GetPullRequestListQuery = graphql(`
  query GetPullRequestList(
    $owner: String!
    $repo: String!
    $cursor: String
    $first: Int = 100
  ) {
    repository(owner: $owner, name: $repo) {
      pullRequests(
        first: $first
        after: $cursor
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          number
          updatedAt
        }
      }
    }
  }
`)

const GetPullRequestQuery = graphql(`
  query GetPullRequest($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        databaseId
        number
        state
        title
        body
        url
        isDraft
        createdAt
        updatedAt
        mergedAt
        closedAt
        additions
        deletions
        changedFiles
        headRefName
        baseRefName
        mergeCommit {
          oid
        }
        author {
          __typename
          login
        }
        assignees(first: 100) {
          nodes {
            login
          }
        }
        reviewRequests(first: 100) {
          nodes {
            requestedReviewer {
              __typename
              ... on User {
                login
              }
              ... on Bot {
                login
              }
              ... on Mannequin {
                login
              }
            }
          }
        }
      }
    }
  }
`)

const GetPullRequestTimelineQuery = graphql(`
  query GetPullRequestTimeline($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        timelineItems(
          first: 100
          itemTypes: [
            REVIEW_REQUESTED_EVENT
            REVIEW_REQUEST_REMOVED_EVENT
            READY_FOR_REVIEW_EVENT
            CONVERT_TO_DRAFT_EVENT
            REVIEW_DISMISSED_EVENT
            DEPLOYED_EVENT
            CLOSED_EVENT
            REOPENED_EVENT
            MERGED_EVENT
            HEAD_REF_FORCE_PUSHED_EVENT
          ]
        ) {
          nodes {
            __typename
            ... on ReviewRequestedEvent {
              createdAt
              requestedReviewer {
                __typename
                ... on User {
                  login
                }
                ... on Bot {
                  login
                }
                ... on Mannequin {
                  login
                }
              }
            }
            ... on ReviewRequestRemovedEvent {
              createdAt
              requestedReviewer {
                __typename
                ... on User {
                  login
                }
                ... on Bot {
                  login
                }
                ... on Mannequin {
                  login
                }
              }
            }
            ... on ReadyForReviewEvent {
              createdAt
              actor {
                login
              }
            }
            ... on ConvertToDraftEvent {
              createdAt
              actor {
                login
              }
            }
            ... on ReviewDismissedEvent {
              createdAt
              actor {
                login
              }
            }
            ... on DeployedEvent {
              createdAt
              actor {
                login
              }
              deployment {
                environment
              }
            }
            ... on ClosedEvent {
              createdAt
              actor {
                login
              }
            }
            ... on ReopenedEvent {
              createdAt
              actor {
                login
              }
            }
            ... on MergedEvent {
              createdAt
              actor {
                login
              }
            }
            ... on HeadRefForcePushedEvent {
              createdAt
              actor {
                login
              }
            }
          }
        }
      }
    }
  }
`)

const GetPullRequestCommitsQuery = graphql(`
  query GetPullRequestCommits(
    $owner: String!
    $repo: String!
    $number: Int!
    $cursor: String
  ) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        commits(first: 100, after: $cursor) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            commit {
              oid
              commitUrl
              committedDate
              committer {
                user {
                  login
                }
              }
            }
          }
        }
      }
    }
  }
`)

const GetPullRequestReviewsQuery = graphql(`
  query GetPullRequestReviews(
    $owner: String!
    $repo: String!
    $number: Int!
    $cursor: String
  ) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        reviews(first: 100, after: $cursor) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            databaseId
            state
            url
            submittedAt
            author {
              __typename
              login
            }
          }
        }
      }
    }
  }
`)

const GetPullRequestCommentsQuery = graphql(`
  query GetPullRequestComments(
    $owner: String!
    $repo: String!
    $number: Int!
    $commentsCursor: String
    $reviewThreadsCursor: String
  ) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        comments(first: 100, after: $commentsCursor) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            databaseId
            url
            createdAt
            author {
              __typename
              login
            }
          }
        }
        reviewThreads(first: 100, after: $reviewThreadsCursor) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            comments(first: 100) {
              nodes {
                databaseId
                url
                createdAt
                author {
                  __typename
                  login
                }
              }
            }
          }
        }
      }
    }
  }
`)

const GetPullRequestsWithDetailsQuery = graphql(`
  query GetPullRequestsWithDetails(
    $owner: String!
    $repo: String!
    $cursor: String
    $first: Int = 25
  ) {
    repository(owner: $owner, name: $repo) {
      pullRequests(
        first: $first
        after: $cursor
        orderBy: { field: CREATED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          databaseId
          number
          state
          title
          body
          url
          isDraft
          createdAt
          updatedAt
          mergedAt
          closedAt
          additions
          deletions
          changedFiles
          headRefName
          baseRefName
          mergeCommit {
            oid
          }
          author {
            __typename
            login
          }
          assignees(first: 10) {
            nodes {
              login
            }
          }
          reviewRequests(first: 10) {
            nodes {
              requestedReviewer {
                __typename
                ... on User {
                  login
                }
                ... on Bot {
                  login
                }
                ... on Mannequin {
                  login
                }
              }
            }
          }
          timelineItems(
            first: 50
            itemTypes: [
              REVIEW_REQUESTED_EVENT
              REVIEW_REQUEST_REMOVED_EVENT
              READY_FOR_REVIEW_EVENT
              CONVERT_TO_DRAFT_EVENT
              REVIEW_DISMISSED_EVENT
              DEPLOYED_EVENT
              CLOSED_EVENT
              REOPENED_EVENT
              MERGED_EVENT
              HEAD_REF_FORCE_PUSHED_EVENT
            ]
          ) {
            pageInfo {
              hasNextPage
            }
            nodes {
              __typename
              ... on ReviewRequestedEvent {
                createdAt
                requestedReviewer {
                  __typename
                  ... on User {
                    login
                  }
                  ... on Bot {
                    login
                  }
                  ... on Mannequin {
                    login
                  }
                }
              }
              ... on ReviewRequestRemovedEvent {
                createdAt
                requestedReviewer {
                  __typename
                  ... on User {
                    login
                  }
                  ... on Bot {
                    login
                  }
                  ... on Mannequin {
                    login
                  }
                }
              }
              ... on ReadyForReviewEvent {
                createdAt
                actor {
                  login
                }
              }
              ... on ConvertToDraftEvent {
                createdAt
                actor {
                  login
                }
              }
              ... on ReviewDismissedEvent {
                createdAt
                actor {
                  login
                }
              }
              ... on DeployedEvent {
                createdAt
                actor {
                  login
                }
                deployment {
                  environment
                }
              }
              ... on ClosedEvent {
                createdAt
                actor {
                  login
                }
              }
              ... on ReopenedEvent {
                createdAt
                actor {
                  login
                }
              }
              ... on MergedEvent {
                createdAt
                actor {
                  login
                }
              }
              ... on HeadRefForcePushedEvent {
                createdAt
                actor {
                  login
                }
              }
            }
          }
          # ネストして取得
          commits(first: 100) {
            pageInfo {
              hasNextPage
            }
            nodes {
              commit {
                oid
                commitUrl
                committedDate
                committer {
                  user {
                    login
                  }
                }
              }
            }
          }
          reviews(first: 100) {
            pageInfo {
              hasNextPage
            }
            nodes {
              databaseId
              state
              url
              submittedAt
              author {
                __typename
                login
              }
            }
          }
          comments(first: 100) {
            pageInfo {
              hasNextPage
            }
            nodes {
              databaseId
              url
              createdAt
              author {
                __typename
                login
              }
            }
          }
          reviewThreads(first: 50) {
            pageInfo {
              hasNextPage
            }
            nodes {
              comments(first: 20) {
                pageInfo {
                  hasNextPage
                }
                nodes {
                  databaseId
                  url
                  createdAt
                  author {
                    __typename
                    login
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`)

const GetTagsQuery = graphql(`
  query GetTags($owner: String!, $repo: String!, $cursor: String) {
    repository(owner: $owner, name: $repo) {
      refs(refPrefix: "refs/tags/", first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          target {
            __typename
            oid
            ... on Commit {
              committedDate
            }
            ... on Tag {
              tagger {
                date
              }
              target {
                __typename
                ... on Commit {
                  oid
                  committedDate
                }
              }
            }
          }
        }
      }
    }
  }
`)

function getErrorStatus(error: unknown): number | null {
  return error && typeof error === 'object' && 'status' in error
    ? (error as { status: number }).status
    : null
}

function isTransientError(error: unknown): boolean {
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

const repositoryMissing = (r: unknown): boolean =>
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

function shapeTimelineNodes(
  nodes: readonly (Record<string, unknown> | null)[],
): ShapedTimelineItem[] {
  const items: ShapedTimelineItem[] = []
  for (const node of nodes) {
    if (!node || !('__typename' in node) || !('createdAt' in node)) continue
    const type = node.__typename as string
    const createdAt = node.createdAt as string

    if ('requestedReviewer' in node && node.requestedReviewer) {
      const rr = node.requestedReviewer as {
        __typename?: 'User' | 'Bot' | 'Mannequin'
        login?: string
        name?: string
      }
      items.push({
        type,
        createdAt,
        reviewer: rr.login ?? rr.name ?? null,
        reviewerType: rr.__typename ?? null,
      })
      continue
    }

    if ('deployment' in node && node.deployment) {
      const dep = node.deployment as { environment?: string }
      items.push({
        type,
        createdAt,
        actor: (node.actor as { login?: string } | null)?.login ?? null,
        environment: dep.environment ?? null,
      })
      continue
    }

    items.push({
      type,
      createdAt,
      actor: (node.actor as { login?: string } | null)?.login ?? null,
    })
  }
  return items
}

export function buildRequestedAtMap(
  items: ShapedTimelineItem[],
): Map<string, string> {
  const map = new Map<string, string>()
  for (const item of items) {
    if (item.type !== 'ReviewRequestedEvent' || !item.reviewer) continue
    const existing = map.get(item.reviewer)
    if (!existing || item.createdAt > existing) {
      map.set(item.reviewer, item.createdAt)
    }
  }
  return map
}

function shapeCommentNode(node: {
  databaseId: number | null
  author: { __typename: string; login: string } | null
  url: string
  createdAt: string
}): ShapedGitHubIssueComment | null {
  if (!node.databaseId) return null
  return {
    id: node.databaseId,
    user: node.author?.login ?? null,
    isBot: node.author?.__typename === 'Bot',
    url: node.url,
    createdAt: node.createdAt,
  }
}

function shapeCommitNode(node: {
  commit: {
    oid: string
    commitUrl: string
    committedDate: string
    committer: { user: { login: string } | null } | null
  }
}): ShapedGitHubCommit {
  return {
    sha: node.commit.oid,
    url: node.commit.commitUrl,
    committer: node.commit.committer?.user?.login ?? null,
    date: node.commit.committedDate,
  }
}

function shapeReviewNode(node: {
  databaseId: number | null
  author: { __typename: string; login: string } | null
  state: ShapedGitHubReview['state']
  url: string
  submittedAt: string | null
}): ShapedGitHubReview | null {
  if (!node.databaseId) return null
  return {
    id: node.databaseId,
    user: node.author?.login ?? null,
    isBot: node.author?.__typename === 'Bot',
    state: node.state,
    url: node.url,
    submittedAt: node.submittedAt ?? null,
  }
}

function shapePullRequestNode(
  node: {
    databaseId?: number | null
    number: number
    state: string
    title: string
    body?: string | null
    url: string
    isDraft: boolean
    createdAt: string
    updatedAt: string
    mergedAt?: string | null
    closedAt?: string | null
    additions?: number | null
    deletions?: number | null
    changedFiles?: number | null
    headRefName: string
    baseRefName: string
    mergeCommit?: { oid: string } | null
    author?: { __typename: string; login: string } | null
    assignees: { nodes?: Array<{ login: string } | null> | null }
    reviewRequests?: {
      nodes?: Array<{
        requestedReviewer?: {
          __typename: string
          login?: string
        } | null
      } | null> | null
    } | null
  } | null,
  owner: string,
  repo: string,
): ShapedGitHubPullRequest | null {
  if (!node?.databaseId) return null

  const state = node.state === 'OPEN' ? 'open' : ('closed' as 'open' | 'closed')

  const reviewers: { login: string; requestedAt: string | null }[] = []
  if (node.reviewRequests?.nodes) {
    for (const rr of node.reviewRequests.nodes) {
      const reviewer = rr?.requestedReviewer
      if (
        reviewer?.login &&
        (reviewer.__typename === 'User' ||
          reviewer.__typename === 'Bot' ||
          reviewer.__typename === 'Mannequin')
      ) {
        reviewers.push({ login: reviewer.login, requestedAt: null })
      }
    }
  }

  return {
    id: node.databaseId,
    organization: owner,
    repo,
    number: node.number,
    state,
    title: node.title,
    body: node.body ?? null,
    url: node.url,
    author: node.author?.login ?? null,
    authorIsBot: node.author?.__typename === 'Bot',
    assignees:
      node.assignees.nodes?.filter((n) => n != null).map((n) => n.login) ?? [],
    reviewers,
    draft: node.isDraft,
    sourceBranch: node.headRefName,
    targetBranch: node.baseRefName,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    mergedAt: node.mergedAt ?? null,
    closedAt: node.closedAt ?? null,
    mergeCommitSha: node.mergeCommit?.oid ?? null,
    additions: node.additions ?? null,
    deletions: node.deletions ?? null,
    changedFiles: node.changedFiles ?? null,
    files: [],
  }
}

interface createFetcherProps {
  owner: string
  repo: string
  octokit: Octokit
}
const REQUEST_TIMEOUT_MS = 30_000
const COMPARE_MAX_COMMITS = 5000

/** compare API のうち、取り直しても結果が変わらない失敗 (コミットが無い、共通の祖先が無い) */
export function isPermanentCompareError(e: unknown): boolean {
  const status = (e as { status?: unknown } | null)?.status
  return status === 404 || status === 422
}

export function shapeTagNode(node: {
  name: string
  target: {
    __typename: string
    oid: string
    committedDate?: string | null
    tagger?: { date: string | null } | null
    target?: {
      __typename: string
      oid?: string
      committedDate?: string | null
    } | null
  } | null
}): ShapedGitHubTag | null {
  const target = node.target
  if (!target) return null

  let sha: string
  let committedDate: string | null | undefined

  if (target.__typename === 'Tag') {
    const innerTarget = target.target
    if (innerTarget?.__typename === 'Commit' && innerTarget.oid) {
      sha = innerTarget.oid
      const rawDate = target.tagger?.date ?? innerTarget.committedDate
      committedDate = rawDate ? dayjs(rawDate).utc().toISOString() : rawDate
    } else {
      return null
    }
  } else if (target.__typename === 'Commit') {
    sha = target.oid
    committedDate = target.committedDate
  } else {
    return null
  }

  if (!committedDate) return null
  return { name: node.name, sha, committedAt: committedDate }
}

export const createFetcher = ({ owner, repo, octokit }: createFetcherProps) => {
  async function graphqlWithTimeout<T>(
    query: string,
    variables: Record<string, unknown>,
    maxRetries = 2,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await Promise.race([
          octokit.graphql<T>(query, variables),
          new Promise<never>((_, reject) =>
            setTimeout(
              () =>
                reject(
                  Object.assign(new Error('GraphQL request timeout'), {
                    status: 504,
                  }),
                ),
              REQUEST_TIMEOUT_MS,
            ),
          ),
        ])
      } catch (error) {
        if (isTransientError(error) && attempt < maxRetries) {
          logger.warn(
            `GraphQL transient error (${getErrorStatus(error)}), retrying (${attempt + 1}/${maxRetries})...`,
          )
          continue
        }
        throw error
      }
    }
  }

  const pullrequests = () => {
    type Result = ResultOf<typeof GetPullRequestsQuery>
    type PrNode = NonNullable<
      NonNullable<Result['repository']>['pullRequests']['nodes']
    >[number]
    const queryStr = print(GetPullRequestsQuery)

    return paginateGraphQL<Result, PrNode, ShapedGitHubPullRequest>(
      (vars) => graphqlWithTimeout<Result>(queryStr, { owner, repo, ...vars }),
      (r) => r?.repository?.pullRequests ?? null,
      (node) => shapePullRequestNode(node, owner, repo),
      {
        minPageSize: 10,
        label: `pullrequests(${owner}/${repo})`,
        isResourceMissing: repositoryMissing,
      },
    )
  }

  const pullrequestList = async (stopBefore?: string) => {
    type Result = ResultOf<typeof GetPullRequestListQuery>
    type Node = { number: number; updatedAt: string }
    const queryStr = print(GetPullRequestListQuery)

    const { items, complete } = await paginateGraphQLWithStatus<
      Result,
      Node,
      { number: number; updatedAt: string }
    >(
      (vars) => graphqlWithTimeout<Result>(queryStr, { owner, repo, ...vars }),
      (r) => r?.repository?.pullRequests ?? null,
      (node) => ({ number: node.number, updatedAt: node.updatedAt }),
      {
        minPageSize: 10,
        label: `pullrequestList(${owner}/${repo})`,
        isResourceMissing: repositoryMissing,
        shouldStop: stopBefore
          ? (node) => node.updatedAt <= stopBefore
          : undefined,
      },
    )
    if (!complete) {
      logger.warn(
        `pullrequestList(${owner}/${repo}): GitHub did not return the whole PR list; the scan watermark stays`,
      )
    }
    return { prs: items, complete }
  }

  const pullrequest = async (
    pullNumber: number,
  ): Promise<ShapedGitHubPullRequest> => {
    type PRResult = ResultOf<typeof GetPullRequestQuery>

    const queryStr = print(GetPullRequestQuery)
    const result = await graphqlWithTimeout<PRResult>(queryStr, {
      owner,
      repo,
      number: pullNumber,
    })

    if (repositoryMissing(result)) {
      throw new GraphQLResourceMissingError(
        `pullrequest(${owner}/${repo}): repository not found`,
      )
    }
    const node = result?.repository?.pullRequest ?? null
    const shaped = shapePullRequestNode(node, owner, repo)
    if (!shaped) {
      throw new Error(`PR #${pullNumber} not found in ${owner}/${repo}`)
    }
    return shaped
  }

  const commits = (pullNumber: number) => {
    type Result = ResultOf<typeof GetPullRequestCommitsQuery>
    const queryStr = print(GetPullRequestCommitsQuery)

    return paginateGraphQL(
      (vars) =>
        graphqlWithTimeout<Result>(queryStr, {
          owner,
          repo,
          number: pullNumber,
          ...vars,
        }),
      (r) => r.repository?.pullRequest?.commits ?? null,
      shapeCommitNode,
    )
  }

  const comments = async (pullNumber: number) => {
    type Result = ResultOf<typeof GetPullRequestCommentsQuery>
    const queryStr = print(GetPullRequestCommentsQuery)

    const issueComments = await paginateGraphQL(
      (vars) =>
        graphqlWithTimeout<Result>(queryStr, {
          owner,
          repo,
          number: pullNumber,
          commentsCursor: vars.cursor,
          reviewThreadsCursor: null,
          first: undefined,
        }),
      (r) => r.repository?.pullRequest?.comments ?? null,
      shapeCommentNode,
    )

    const reviewComments: ShapedGitHubReviewComment[] = []
    let reviewThreadsCursor: string | null = null
    let hasMoreThreads = true

    while (hasMoreThreads) {
      const result: Result = await graphqlWithTimeout<Result>(queryStr, {
        owner,
        repo,
        number: pullNumber,
        commentsCursor: null,
        reviewThreadsCursor,
      })

      const reviewThreads = result.repository?.pullRequest?.reviewThreads
      if (!reviewThreads?.nodes) break

      for (const thread of reviewThreads.nodes) {
        if (!thread?.comments?.nodes) continue
        for (const node of thread.comments.nodes) {
          if (!node) continue
          const shaped = shapeCommentNode(node)
          if (shaped) reviewComments.push(shaped)
        }
      }

      hasMoreThreads = reviewThreads.pageInfo.hasNextPage
      reviewThreadsCursor = reviewThreads.pageInfo.endCursor ?? null
    }

    const allComments = [...issueComments, ...reviewComments] as (
      | ShapedGitHubIssueComment
      | ShapedGitHubReviewComment
    )[]
    allComments.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    return allComments
  }

  const reviews = (pullNumber: number) => {
    type Result = ResultOf<typeof GetPullRequestReviewsQuery>
    const queryStr = print(GetPullRequestReviewsQuery)

    return paginateGraphQL(
      (vars) =>
        graphqlWithTimeout<Result>(queryStr, {
          owner,
          repo,
          number: pullNumber,
          ...vars,
        }),
      (r) => r.repository?.pullRequest?.reviews ?? null,
      shapeReviewNode,
    )
  }

  const tags = () => {
    type Result = ResultOf<typeof GetTagsQuery>
    const queryStr = print(GetTagsQuery)

    return paginateGraphQL(
      (vars) => graphqlWithTimeout<Result>(queryStr, { owner, repo, ...vars }),
      (r) => r.repository?.refs ?? null,
      shapeTagNode,
      {
        label: `tags(${owner}/${repo})`,
        isResourceMissing: repositoryMissing,
      },
    )
  }

  const pullrequestsWithDetails = () => {
    type Result = ResultOf<typeof GetPullRequestsWithDetailsQuery>
    type PrDetailNode = NonNullable<
      NonNullable<
        NonNullable<Result['repository']>['pullRequests']['nodes']
      >[number]
    >
    const queryStr = print(GetPullRequestsWithDetailsQuery)

    return paginateGraphQL<
      Result,
      PrDetailNode,
      ShapedGitHubPullRequestWithDetails
    >(
      (vars) => graphqlWithTimeout<Result>(queryStr, { owner, repo, ...vars }),
      (r) => r?.repository?.pullRequests ?? null,
      (node) => {
        const basePr = shapePullRequestNode(node, owner, repo)
        if (!basePr) return null

        const prTimelineItems = node.timelineItems?.nodes
          ? shapeTimelineNodes(
              node.timelineItems.nodes as readonly (Record<
                string,
                unknown
              > | null)[],
            )
          : []
        const requestedAtMap = buildRequestedAtMap(prTimelineItems)
        const pr: ShapedGitHubPullRequest = {
          ...basePr,
          reviewers: basePr.reviewers.map((r) => ({
            ...r,
            requestedAt: requestedAtMap.get(r.login) ?? r.requestedAt,
          })),
        }

        const prCommits: ShapedGitHubCommit[] = []
        for (const commitNode of node.commits?.nodes ?? []) {
          if (!commitNode) continue
          prCommits.push(shapeCommitNode(commitNode))
        }

        const prReviews: ShapedGitHubReview[] = []
        for (const reviewNode of node.reviews?.nodes ?? []) {
          if (!reviewNode) continue
          const shaped = shapeReviewNode(reviewNode)
          if (shaped) prReviews.push(shaped)
        }

        const prComments: (
          | ShapedGitHubIssueComment
          | ShapedGitHubReviewComment
        )[] = []
        for (const commentNode of node.comments?.nodes ?? []) {
          if (!commentNode) continue
          const shaped = shapeCommentNode(commentNode)
          if (shaped) prComments.push(shaped)
        }

        let needsMoreReviewThreadComments = false
        for (const thread of node.reviewThreads?.nodes ?? []) {
          if (!thread?.comments) continue
          if (thread.comments.pageInfo.hasNextPage) {
            needsMoreReviewThreadComments = true
          }
          for (const commentNode of thread.comments.nodes ?? []) {
            if (!commentNode) continue
            const shaped = shapeCommentNode(commentNode)
            if (shaped) prComments.push(shaped)
          }
        }

        prComments.sort((a, b) => a.createdAt.localeCompare(b.createdAt))

        return {
          pr,
          commits: prCommits,
          reviews: prReviews,
          comments: prComments,
          timelineItems: prTimelineItems,
          needsMoreCommits: node.commits?.pageInfo.hasNextPage ?? false,
          needsMoreReviews: node.reviews?.pageInfo.hasNextPage ?? false,
          needsMoreComments: node.comments?.pageInfo.hasNextPage ?? false,
          needsMoreReviewThreads:
            node.reviewThreads?.pageInfo.hasNextPage ?? false,
          needsMoreReviewThreadComments,
          needsMoreTimelineItems:
            node.timelineItems?.pageInfo.hasNextPage ?? false,
        }
      },
      {
        initialPageSize: 25,
        minPageSize: 5,
        label: `pullrequestsWithDetails(${owner}/${repo})`,
        isResourceMissing: repositoryMissing,
      },
    )
  }

  const timelineItems = async (
    pullNumber: number,
  ): Promise<ShapedTimelineItem[]> => {
    type Result = ResultOf<typeof GetPullRequestTimelineQuery>

    const queryStr = print(GetPullRequestTimelineQuery)
    const result = await graphqlWithTimeout<Result>(queryStr, {
      owner,
      repo,
      number: pullNumber,
    })

    const nodes = result.repository?.pullRequest?.timelineItems?.nodes
    if (!nodes) return []

    return shapeTimelineNodes(nodes)
  }

  const files = async (pullNumber: number) => {
    const allFiles: { path: string; additions: number; deletions: number }[] =
      []
    let page = 1

    while (true) {
      const { data } = await octokit.rest.pulls.listFiles({
        owner,
        repo,
        pull_number: pullNumber,
        per_page: 100,
        page,
      })
      if (data.length === 0) break

      for (const f of data) {
        allFiles.push({
          path: f.filename,
          additions: f.additions,
          deletions: f.deletions,
        })
      }

      if (data.length < 100) break
      page++
    }

    return allFiles
  }

  /** base から head までに入ったコミット (git log base..head)。maxCommits を超える範囲は使わない */
  const compareCommits = async (
    base: string,
    head: string,
    maxCommits = COMPARE_MAX_COMMITS,
  ): Promise<TagRangeCommits> => {
    const shas: string[] = []
    for (let page = 1; ; page++) {
      const { data } = await octokit.rest.repos.compareCommitsWithBasehead({
        owner,
        repo,
        basehead: `${base}...${head}`,
        per_page: 100,
        page,
      })
      if (data.total_commits > maxCommits) return 'unusable'
      for (const c of data.commits) shas.push(c.sha)
      if (data.commits.length < 100 || shas.length >= data.total_commits) {
        return shas
      }
    }
  }

  return {
    pullrequests,
    pullrequestList,
    pullrequest,
    pullrequestsWithDetails,
    commits,
    comments,
    reviews,
    timelineItems,
    files,
    tags,
    compareCommits,
  }
}
