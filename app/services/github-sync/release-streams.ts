import picomatch from 'picomatch'
import type { ShapedGitHubPullRequest, ShapedGitHubTag } from './model'
import {
  buildBranchReleaseLookup,
  buildTagReleaseList,
  findReleaseDateFromTags,
} from './release-detect'
import type {
  AnalyzedPullRequestReleaseStreams,
  PullRequestLoaders,
} from './types'

export interface ReleaseStreamConfig {
  /** null はストリームが無い repo のために組織設定から作った仮のストリーム。対応表には書かない */
  id: string | null
  detectionMethod: 'branch' | 'tags'
  detectionKey: string
  pathFilter: string | null
}

export type PullRequestStreamRelease =
  AnalyzedPullRequestReleaseStreams['streams'][number]

/** 改行かカンマで区切った glob の並び。空なら全 PR を受け取る (catch-all) */
export function parsePathFilter(pathFilter: string | null): string[] {
  if (!pathFilter) return []
  return pathFilter
    .split(/[\n,]/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
}

export function createPathMatcher(
  pathFilter: string | null,
): ((path: string) => boolean) | null {
  const patterns = parsePathFilter(pathFilter)
  if (patterns.length === 0) return null
  return picomatch(patterns, { dot: true })
}

type Resolver = (pr: ShapedGitHubPullRequest) => string | null

interface PreparedStream {
  config: ReleaseStreamConfig
  matchesPath: ((path: string) => boolean) | null
  resolve: Resolver
  branchLookup: Map<number, string> | null
}

export interface ReleaseStreamPlan {
  streams: PreparedStream[]
}

function memoizeTags(
  loaders: Pick<PullRequestLoaders, 'tags'>,
): Pick<PullRequestLoaders, 'tags'> {
  let cached: Promise<ShapedGitHubTag[]> | null = null
  return {
    tags: () => {
      cached ??= loaders.tags()
      return cached
    },
  }
}

export async function prepareReleaseStreams(
  streams: readonly ReleaseStreamConfig[],
  pullrequests: ShapedGitHubPullRequest[],
  loaders: Pick<PullRequestLoaders, 'tags'>,
): Promise<ReleaseStreamPlan> {
  const tagLoaders = memoizeTags(loaders)
  const prepared: PreparedStream[] = []
  for (const config of streams) {
    const matchesPath = createPathMatcher(config.pathFilter)
    if (config.detectionMethod === 'branch') {
      const branchLookup = buildBranchReleaseLookup(
        pullrequests,
        config.detectionKey,
      )
      prepared.push({
        config,
        matchesPath,
        branchLookup,
        resolve: (pr) => branchLookup.get(pr.number) ?? null,
      })
    } else {
      const tagList = await buildTagReleaseList(tagLoaders, config.detectionKey)
      prepared.push({
        config,
        matchesPath,
        branchLookup: null,
        resolve: (pr) =>
          pr.mergedAt ? findReleaseDateFromTags(pr.mergedAt, tagList) : null,
      })
    }
  }
  return { streams: prepared }
}

function belongsTo(stream: PreparedStream, pr: ShapedGitHubPullRequest) {
  if (!stream.matchesPath) return true
  const matches = stream.matchesPath
  return pr.files.some((f) => matches(f.path))
}

export interface PullRequestReleaseResult {
  /** 属する全ストリームのうち最も早いリリース時刻 */
  releasedAt: string | null
  /** 対応表に書く行。仮のストリーム (id: null) の分は含まない */
  streams: PullRequestStreamRelease[]
}

export function resolvePullRequestRelease(
  plan: ReleaseStreamPlan,
  pr: ShapedGitHubPullRequest,
): PullRequestReleaseResult {
  let releasedAt: string | null = null
  const streams: PullRequestStreamRelease[] = []
  for (const stream of plan.streams) {
    if (!belongsTo(stream, pr)) continue
    const streamReleasedAt = pr.mergedAt ? stream.resolve(pr) : null
    if (streamReleasedAt && (!releasedAt || streamReleasedAt < releasedAt)) {
      releasedAt = streamReleasedAt
    }
    if (stream.config.id) {
      streams.push({
        releaseStreamId: stream.config.id,
        releasedAt: streamReleasedAt,
      })
    }
  }
  return { releasedAt, streams }
}

/**
 * 分析対象を広げる。
 * - branch 方式: 対象の PR がリリースブランチへのマージなら、同じ時刻にリリースされた PR も入れ直す
 * - 前回まだリリースされていなかった PR のうち、今回リリース時刻が決まるものを入れる
 *   (新しいタグが付いても PR 自体は更新されないので、こうしないと取り込まれない)
 */
export function expandAnalysisTargets(
  plan: ReleaseStreamPlan,
  pullrequests: ShapedGitHubPullRequest[],
  filterPrNumbers: Set<number> | undefined,
  pendingPrNumbers: ReadonlySet<number>,
): Set<number> | undefined {
  if (!filterPrNumbers || filterPrNumbers.size === 0) return filterPrNumbers

  const expanded = new Set(filterPrNumbers)
  for (const stream of plan.streams) {
    const lookup = stream.branchLookup
    if (!lookup) continue
    const releaseTimes = new Set<string>()
    for (const pr of pullrequests) {
      if (
        filterPrNumbers.has(pr.number) &&
        pr.targetBranch === stream.config.detectionKey
      ) {
        const releasedAt = lookup.get(pr.number)
        if (releasedAt) releaseTimes.add(releasedAt)
      }
    }
    if (releaseTimes.size === 0) continue
    for (const [prNumber, releasedAt] of lookup) {
      if (releaseTimes.has(releasedAt)) expanded.add(prNumber)
    }
  }

  if (pendingPrNumbers.size > 0) {
    for (const pr of pullrequests) {
      if (expanded.has(pr.number) || !pendingPrNumbers.has(pr.number)) continue
      if (resolvePullRequestRelease(plan, pr).releasedAt)
        expanded.add(pr.number)
    }
  }
  return expanded
}
