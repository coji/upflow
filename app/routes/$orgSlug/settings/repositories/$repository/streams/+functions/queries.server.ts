import type {
  ShapedGitHubPullRequest,
  ShapedGitHubTag,
} from '~/app/services/github-sync/model'
import { filterTagsByPattern } from '~/app/services/github-sync/release-detect'
import { createPathMatcher } from '~/app/services/github-sync/release-streams'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

/** 試しや未割り当ての一覧で見る、直近のマージ済み PR の数 */
export const RECENT_PR_SCAN_LIMIT = 500
const SAMPLE_SIZE = 5

export const listReleaseStreams = async (
  organizationId: OrganizationId,
  repositoryId: string,
) => {
  return await getTenantDb(organizationId)
    .selectFrom('releaseStreams')
    .leftJoin(
      'pullRequestReleaseStreams',
      'pullRequestReleaseStreams.releaseStreamId',
      'releaseStreams.id',
    )
    .select((eb) => [
      'releaseStreams.id',
      'releaseStreams.name',
      'releaseStreams.detectionMethod',
      'releaseStreams.detectionKey',
      'releaseStreams.pathFilter',
      'releaseStreams.displayOrder',
      eb.fn
        .count<number>('pullRequestReleaseStreams.pullRequestNumber')
        .as('assignedCount'),
    ])
    .where('releaseStreams.repositoryId', '=', repositoryId)
    .groupBy('releaseStreams.id')
    .orderBy('releaseStreams.displayOrder')
    .orderBy('releaseStreams.name')
    .execute()
}

type RecentPull = Pick<ShapedGitHubPullRequest, 'number' | 'title' | 'files'>

async function listRecentMergedPulls(
  organizationId: OrganizationId,
  repositoryId: string,
): Promise<RecentPull[]> {
  const rows = await getTenantDb(organizationId)
    .selectFrom('pullRequests')
    .innerJoin('githubRawData', (join) =>
      join
        .onRef('githubRawData.repositoryId', '=', 'pullRequests.repositoryId')
        .onRef('githubRawData.pullRequestNumber', '=', 'pullRequests.number'),
    )
    .select([
      'pullRequests.number',
      'pullRequests.title',
      'githubRawData.pullRequest',
    ])
    .where('pullRequests.repositoryId', '=', repositoryId)
    .where('pullRequests.mergedAt', 'is not', null)
    .orderBy('pullRequests.mergedAt', 'desc')
    .limit(RECENT_PR_SCAN_LIMIT)
    .execute()
  return rows.map((r) => ({
    number: r.number,
    title: r.title,
    files: (r.pullRequest as ShapedGitHubPullRequest | null)?.files ?? [],
  }))
}

async function loadStoredTags(
  organizationId: OrganizationId,
  repositoryId: string,
): Promise<ShapedGitHubTag[] | null> {
  const row = await getTenantDb(organizationId)
    .selectFrom('githubRawTags')
    .select('tags')
    .where('repositoryId', '=', repositoryId)
    .executeTakeFirst()
  return row ? (row.tags as ShapedGitHubTag[]) : null
}

export interface ReleaseStreamPreview {
  tags: {
    /** タグをまだ取得していない (タグ方式のストリームが無かった) なら null */
    matchedCount: number | null
    latest: { name: string; committedAt: string }[]
  } | null
  branch: { mergedCount: number } | null
  paths: {
    scanned: number
    matchedCount: number
    samples: { number: number; title: string }[]
  }
}

export const previewReleaseStream = async (
  organizationId: OrganizationId,
  repositoryId: string,
  input: {
    detectionMethod: 'branch' | 'tags'
    detectionKey: string
    pathFilter: string | null
  },
): Promise<ReleaseStreamPreview> => {
  let tags: ReleaseStreamPreview['tags'] = null
  let branch: ReleaseStreamPreview['branch'] = null
  if (input.detectionMethod === 'tags') {
    const stored = await loadStoredTags(organizationId, repositoryId)
    const matched = stored
      ? filterTagsByPattern(stored, input.detectionKey)
      : []
    tags = {
      matchedCount: stored ? matched.length : null,
      latest: matched
        .slice(-SAMPLE_SIZE)
        .reverse()
        .map((t) => ({ name: t.name, committedAt: t.committedAt })),
    }
  } else {
    const row = await getTenantDb(organizationId)
      .selectFrom('pullRequests')
      .select((eb) => eb.fn.countAll<number>().as('n'))
      .where('repositoryId', '=', repositoryId)
      .where('targetBranch', '=', input.detectionKey)
      .where('mergedAt', 'is not', null)
      .executeTakeFirstOrThrow()
    branch = { mergedCount: Number(row.n) }
  }

  const pulls = await listRecentMergedPulls(organizationId, repositoryId)
  const matches = createPathMatcher(input.pathFilter)
  const matched = matches
    ? pulls.filter((p) => p.files.some((f) => matches(f.path)))
    : pulls
  return {
    tags,
    branch,
    paths: {
      scanned: pulls.length,
      matchedCount: matched.length,
      samples: matched
        .slice(0, SAMPLE_SIZE)
        .map(({ number, title }) => ({ number, title })),
    },
  }
}

/**
 * 直近のマージ済み PR のうち、どのストリームの path_filter にも合わない PR。
 * 保存済みの対応表ではなく変更ファイルから毎回求めるので、設定を変えた直後でも正しい。
 */
export const listUnassignedPullRequests = async (
  organizationId: OrganizationId,
  repositoryId: string,
  pathFilters: (string | null)[],
) => {
  const matchers = pathFilters.map(createPathMatcher)
  if (matchers.length === 0 || matchers.some((m) => m === null)) {
    return { scanned: 0, count: 0, pulls: [] }
  }
  const pulls = await listRecentMergedPulls(organizationId, repositoryId)
  const unassigned = pulls.filter(
    (p) => !matchers.some((matches) => p.files.some((f) => matches?.(f.path))),
  )
  return {
    scanned: pulls.length,
    count: unassigned.length,
    pulls: unassigned
      .slice(0, 20)
      .map(({ number, title }) => ({ number, title })),
  }
}
