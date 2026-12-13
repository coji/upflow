import picomatch from 'picomatch'
import type { ShapedGitHubPullRequest, ShapedGitHubTag } from './model'
import {
  buildBranchReleaseLookup,
  buildTagReleaseList,
  buildTagReleaseResolver,
  listTagRanges,
  tagRangeKey,
} from './release-detect'
import type {
  AnalyzedPullRequestReleaseStreams,
  PullRequestLoaders,
  TagRangeCommits,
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

type TagLoaders = Pick<PullRequestLoaders, 'tags' | 'tagRanges'>

function memoizeTags(loaders: TagLoaders): TagLoaders {
  let tags: Promise<ShapedGitHubTag[]> | null = null
  let ranges: Promise<Map<string, TagRangeCommits>> | null = null
  return {
    tags: () => {
      tags ??= loaders.tags()
      return tags
    },
    tagRanges: () => {
      ranges ??= loaders.tagRanges()
      return ranges
    },
  }
}

export async function prepareReleaseStreams(
  streams: readonly ReleaseStreamConfig[],
  pullrequests: ShapedGitHubPullRequest[],
  loaders: TagLoaders,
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
      const [tagList, ranges] = await Promise.all([
        buildTagReleaseList(tagLoaders, config.detectionKey),
        tagLoaders.tagRanges(),
      ])
      const resolve = buildTagReleaseResolver(tagList, ranges)
      prepared.push({ config, matchesPath, branchLookup: null, resolve })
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

/**
 * タグ方式のストリームについて、まだ取得していないタグ間の範囲を新しい順に返す。
 * 新しいタグほど今の PR の判定に効くので先に取る。
 */
export async function listMissingTagRanges(
  streams: readonly Pick<
    ReleaseStreamConfig,
    'detectionMethod' | 'detectionKey'
  >[],
  allTags: readonly ShapedGitHubTag[],
  storedKeys: ReadonlySet<string>,
): Promise<{ base: string; head: string; headCommittedAt: string }[]> {
  const loaders = { tags: () => Promise.resolve([...allTags]) }
  const missing = new Map<
    string,
    { base: string; head: string; headCommittedAt: string }
  >()
  for (const stream of streams) {
    if (stream.detectionMethod !== 'tags') continue
    const sorted = await buildTagReleaseList(loaders, stream.detectionKey)
    const committedAtBySha = new Map(sorted.map((t) => [t.sha, t.committedAt]))
    for (const range of listTagRanges(sorted)) {
      const key = tagRangeKey(range.base, range.head)
      if (storedKeys.has(key) || missing.has(key)) continue
      missing.set(key, {
        ...range,
        headCommittedAt: committedAtBySha.get(range.head) ?? '',
      })
    }
  }
  return [...missing.values()].sort((a, b) =>
    b.headCommittedAt.localeCompare(a.headCommittedAt),
  )
}
