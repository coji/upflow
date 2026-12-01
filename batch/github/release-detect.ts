import { logger } from '~/batch/helper/logger'
import type { ShapedGitHubPullRequest } from './model'
import type { PullRequestLoaders } from './types'

type BranchEdge = { targetBranch: string; mergedAt: string }
type AdjacencyList = Map<string, BranchEdge[]>

function buildAdjacencyList(
  mergedPrs: Array<{
    sourceBranch: string
    targetBranch: string
    mergedAt: string
  }>,
): AdjacencyList {
  const adj: AdjacencyList = new Map()
  for (const pr of mergedPrs) {
    let edges = adj.get(pr.sourceBranch)
    if (!edges) {
      edges = []
      adj.set(pr.sourceBranch, edges)
    }
    edges.push({ targetBranch: pr.targetBranch, mergedAt: pr.mergedAt })
  }
  for (const edges of adj.values()) {
    edges.sort((a, b) => a.mergedAt.localeCompare(b.mergedAt))
  }
  return adj
}

function findEarliestRelease(
  startBranch: string,
  afterTime: string,
  releaseBranch: string,
  adj: AdjacencyList,
): string | null {
  const queue: Array<{ branch: string; minTime: string }> = [
    { branch: startBranch, minTime: afterTime },
  ]
  const bestSeen = new Map<string, string>()
  bestSeen.set(startBranch, afterTime)

  let earliestRelease: string | null = null
  let head = 0

  while (head < queue.length) {
    const { branch, minTime } = queue[head++]

    const edges = adj.get(branch)
    if (!edges) continue

    let lo = 0
    let hi = edges.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (edges[mid].mergedAt < minTime) lo = mid + 1
      else hi = mid
    }

    for (let i = lo; i < edges.length; i++) {
      const edge = edges[i]

      if (edge.targetBranch === releaseBranch) {
        if (!earliestRelease || edge.mergedAt < earliestRelease) {
          earliestRelease = edge.mergedAt
        }
        break
      }

      const prevBest = bestSeen.get(edge.targetBranch)
      if (prevBest && prevBest <= edge.mergedAt) continue

      bestSeen.set(edge.targetBranch, edge.mergedAt)
      queue.push({ branch: edge.targetBranch, minTime: edge.mergedAt })
    }
  }

  return earliestRelease
}

export function buildBranchReleaseLookup(
  allPullRequests: ShapedGitHubPullRequest[],
  releaseBranch: string,
): Map<number, string> {
  const result = new Map<number, string>()

  type MergedPr = ShapedGitHubPullRequest & { mergedAt: string }
  const mergedPrs = allPullRequests.filter(
    (pr): pr is MergedPr => pr.state === 'closed' && pr.mergedAt !== null,
  )

  const adj = buildAdjacencyList(
    mergedPrs.map((pr) => ({
      sourceBranch: pr.sourceBranch,
      targetBranch: pr.targetBranch,
      mergedAt: pr.mergedAt,
    })),
  )

  for (const pr of mergedPrs) {
    if (pr.targetBranch === releaseBranch) {
      result.set(pr.number, pr.mergedAt)
      continue
    }

    const releasedAt = findEarliestRelease(
      pr.targetBranch,
      pr.mergedAt,
      releaseBranch,
      adj,
    )
    if (releasedAt) {
      result.set(pr.number, releasedAt)
    }
  }

  return result
}

export async function buildTagReleaseList(
  loaders: Pick<PullRequestLoaders, 'tags'>,
  tagCondition: string,
): Promise<{ committedAt: string }[]> {
  if (tagCondition.length > 200) {
    logger.error(`Tag regex pattern too long (${tagCondition.length} chars)`)
    return []
  }

  let tagRegexp: RegExp
  try {
    tagRegexp = new RegExp(tagCondition)
  } catch {
    logger.error(`Invalid tag regex pattern: ${tagCondition}`)
    return []
  }

  const allTags = await loaders.tags()
  return allTags
    .filter((t) => tagRegexp.test(t.name))
    .sort((a, b) => a.committedAt.localeCompare(b.committedAt))
}

export function findReleaseDateFromTags(
  mergedAt: string,
  sortedTags: { committedAt: string }[],
): string | null {
  let lo = 0
  let hi = sortedTags.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (sortedTags[mid].committedAt < mergedAt) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo < sortedTags.length ? sortedTags[lo].committedAt : null
}
