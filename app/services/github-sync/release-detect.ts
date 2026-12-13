import { logger } from '~/app/libs/logger'
import type { ShapedGitHubPullRequest, ShapedGitHubTag } from './model'
import type { PullRequestLoaders, TagRangeCommits } from './types'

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
): Promise<ShapedGitHubTag[]> {
  const tagRegexp = compileTagPattern(tagCondition)
  if (!tagRegexp) {
    logger.error(`Invalid tag regex pattern: ${tagCondition}`)
    return []
  }
  return filterTags(await loaders.tags(), tagRegexp)
}

export const TAG_PATTERN_MAX_LENGTH = 200

/** タグ名の正規表現。長すぎるか書き方が誤っていれば null */
export function compileTagPattern(pattern: string): RegExp | null {
  if (pattern.length > TAG_PATTERN_MAX_LENGTH) return null
  try {
    return new RegExp(pattern)
  } catch {
    return null
  }
}

export function filterTagsByPattern(
  allTags: readonly ShapedGitHubTag[],
  pattern: string,
): ShapedGitHubTag[] {
  const tagRegexp = compileTagPattern(pattern)
  return tagRegexp ? filterTags(allTags, tagRegexp) : []
}

function filterTags(allTags: readonly ShapedGitHubTag[], tagRegexp: RegExp) {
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

export function tagRangeKey(base: string, head: string) {
  return `${base}...${head}`
}

/** 時刻順に並んだタグの、隣り合う 2 つの間の範囲。同じコミットを指す 2 つは範囲を持たない */
export function listTagRanges(
  sortedTags: readonly ShapedGitHubTag[],
): { base: string; head: string }[] {
  const ranges: { base: string; head: string }[] = []
  for (let i = 1; i < sortedTags.length; i++) {
    const base = sortedTags[i - 1].sha
    const head = sortedTags[i].sha
    if (base !== head) ranges.push({ base, head })
  }
  return ranges
}

/**
 * タグでのリリース時刻を決める関数を作る。
 *
 * 直前のタグとの間に入ったコミット (ranges) が分かっているタグは、PR の merge commit を
 * 含むかで判定する。release ブランチ上に打つタグのように、時刻だけで決めると
 * ブランチを切ったあとに main へ入った PR まで含めてしまうため。
 * 範囲が分からないタグ (最初のタグ、未取得、大きすぎて取らなかった範囲) は、
 * 従来どおり「マージ時刻のあとで最初のタグ」で判定する。
 */
export function buildTagReleaseResolver(
  sortedTags: readonly ShapedGitHubTag[],
  ranges: ReadonlyMap<string, TagRangeCommits>,
): (
  pr: Pick<ShapedGitHubPullRequest, 'mergedAt' | 'mergeCommitSha'>,
) => string | null {
  const releasedAtBySha = new Map<string, string>()
  const timeOnlyTags: ShapedGitHubTag[] = []
  for (let i = 0; i < sortedTags.length; i++) {
    const tag = sortedTags[i]
    if (i === 0) {
      timeOnlyTags.push(tag)
      continue
    }
    const prev = sortedTags[i - 1]
    if (prev.sha === tag.sha) continue
    const commits = ranges.get(tagRangeKey(prev.sha, tag.sha))
    if (commits === undefined || commits === 'unusable') {
      timeOnlyTags.push(tag)
      continue
    }
    for (const sha of commits) {
      if (!releasedAtBySha.has(sha)) releasedAtBySha.set(sha, tag.committedAt)
    }
  }

  return (pr) => {
    if (!pr.mergedAt) return null
    const byCommit = pr.mergeCommitSha
      ? releasedAtBySha.get(pr.mergeCommitSha)
      : undefined
    if (byCommit) return byCommit
    return findReleaseDateFromTags(pr.mergedAt, timeOnlyTags)
  }
}
