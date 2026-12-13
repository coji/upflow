import { print } from 'graphql'
import type { Octokit } from 'octokit'
import { logger } from '~/app/libs/logger'
import type { ResultOf } from './graphql'
import type { TagRangeCommits } from './types'
import {
  GetPullRequestCommentsQuery,
  GetPullRequestCommitsQuery,
  GetPullRequestListQuery,
  GetPullRequestQuery,
  GetPullRequestReviewsQuery,
  GetPullRequestTimelineQuery,
  GetPullRequestsQuery,
  GetPullRequestsWithDetailsQuery,
  GetTagsQuery,
} from './graphql-queries'
import {
  getErrorStatus,
  GraphQLResourceMissingError,
  isTransientError,
  paginateGraphQL,
  paginateGraphQLWithStatus,
  repositoryMissing,
} from './graphql-pagination'
import {
  shapeCommentNode,
  shapeCommitNode,
  shapePullRequestNode,
  shapeReviewNode,
  shapeTimelineNodes,
  shapeTagNode,
  buildRequestedAtMap,
} from './shape-nodes'
import type {
  ShapedGitHubCommit,
  ShapedGitHubIssueComment,
  ShapedGitHubPullRequest,
  ShapedGitHubPullRequestWithDetails,
  ShapedGitHubReview,
  ShapedGitHubReviewComment,
  ShapedTimelineItem,
} from './model'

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
