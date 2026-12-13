import dayjs from '~/app/libs/dayjs'
import type {
  ShapedGitHubCommit,
  ShapedGitHubIssueComment,
  ShapedGitHubPullRequest,
  ShapedGitHubReview,
  ShapedGitHubTag,
  ShapedTimelineItem,
} from './model'

// Turn GitHub GraphQL nodes into the Shaped* records stored in raw data.

export function shapeTimelineNodes(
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

export function shapeCommentNode(node: {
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

export function shapeCommitNode(node: {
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

export function shapeReviewNode(node: {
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

export function shapePullRequestNode(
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
