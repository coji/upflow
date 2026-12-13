import {
  hiddenPrBreakdown,
  type HiddenPrBreakdownInput,
  type HiddenPrBreakdownRow,
} from '~/app/services/pr-query/conditions.server'
import { prInTeam } from '~/app/services/pr-query/team-scope.server'
import {
  type PrScope,
  type ScopedPullRequestQuery,
  scopedPullRequests,
  visiblePullRequests,
} from '~/app/services/pr-query/scope.server'
import { releaseTimesForStream } from '~/app/services/pr-analysis/cycletime'
import {
  joinChosenReleaseStream,
  listReleaseStreamFilterOptions,
  type ReleaseStreamFilterOption,
} from '~/app/services/release-streams.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import type { Basis, CycleTimeRawRow } from './aggregate'

export interface CycleTimeQuery {
  basis: Basis
  sinceDate: string
  /** null なら上限なし (今の期間) */
  untilDate: string | null
  repositoryId?: string | null
  /**
   * リリースの流れ。指定するとその流れに属する PR だけにし、リリース時刻・Deploy Time・
   * Total Time を流れのリリース時刻で数える。呼び出し側で repositoryId の流れか確かめること。
   */
  releaseStreamId?: string | null
}

const inCycleTimePeriod = (
  prs: ScopedPullRequestQuery,
  {
    basis,
    sinceDate,
    untilDate,
    repositoryId,
    releaseStreamId,
  }: CycleTimeQuery,
) => {
  const eventColumn =
    basis === 'merge'
      ? 'pullRequests.mergedAt'
      : releaseStreamId != null
        ? 'pullRequestReleaseStreams.releasedAt'
        : 'pullRequests.releasedAt'
  return prs
    .leftJoin(
      'pullRequestReleaseStreams',
      joinChosenReleaseStream(releaseStreamId ?? null),
    )
    .$if(releaseStreamId != null, (qb) =>
      qb.where('pullRequestReleaseStreams.releaseStreamId', 'is not', null),
    )
    .where(eventColumn, 'is not', null)
    .where(eventColumn, '>=', sinceDate)
    .$if(untilDate !== null, (qb) =>
      qb.where(eventColumn, '<', untilDate as string),
    )
    .$if(repositoryId != null, (qb) =>
      qb.where('pullRequests.repositoryId', '=', repositoryId as string),
    )
}

/**
 * 期間内に merge (release 基準なら release) された PR。段階ごとの日数は
 * crawl が保存した値 (暦日) をそのまま使う。
 */
export const getCycleTimeRawData = async (
  scope: PrScope,
  query: CycleTimeQuery,
): Promise<CycleTimeRawRow[]> => {
  const rows = await inCycleTimePeriod(visiblePullRequests(scope), query)
    .select([
      'pullRequests.repositoryId',
      'pullRequests.repo',
      'pullRequests.number',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.author',
      'companyGithubUsers.displayName as authorDisplayName',
      'pullRequests.state',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.mergedAt',
      'pullRequests.releasedAt',
      'pullRequests.codingTime',
      'pullRequests.pickupTime',
      'pullRequests.reviewTime',
      'pullRequests.deployTime',
      'pullRequests.totalTime',
      'pullRequests.firstCommittedAt',
      'pullRequests.firstReviewedAt',
      'pullRequestReleaseStreams.releasedAt as streamReleasedAt',
    ])
    .execute()
  const hasStream = query.releaseStreamId != null
  return rows.map(
    ({ firstCommittedAt, firstReviewedAt, streamReleasedAt, ...row }) =>
      hasStream
        ? {
            ...row,
            ...releaseTimesForStream({
              firstCommittedAt,
              pullRequestCreatedAt: row.pullRequestCreatedAt,
              firstReviewedAt,
              mergedAt: row.mergedAt,
              releasedAt: streamReleasedAt,
            }),
          }
        : row,
  )
}

export const countCycleTimePullRequests = async (
  scope: PrScope,
  query: CycleTimeQuery,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  await inCycleTimePeriod(scopedPullRequests(scope), query)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()

export interface CycleTimeRepositoryOption {
  id: string
  owner: string
  repo: string
}

const REPOSITORY_OPTION_COLUMNS = [
  'repositories.id',
  'repositories.owner',
  'repositories.repo',
] as const

/**
 * With a team selected: the repositories assigned to the team, plus every
 * repository holding a PR that belongs to the team, so a repository shared
 * by several teams is offered under each of them.
 */
export const listCycleTimeRepositories = async (
  organizationId: OrganizationId,
  teamId?: string | null,
): Promise<CycleTimeRepositoryOption[]> => {
  const tenantDb = getTenantDb(organizationId)
  if (teamId == null) {
    return await tenantDb
      .selectFrom('repositories')
      .select(REPOSITORY_OPTION_COLUMNS)
      .orderBy('owner')
      .orderBy('repo')
      .execute()
  }
  return await tenantDb
    .selectFrom('repositories')
    .where('repositories.teamId', '=', teamId)
    .select(REPOSITORY_OPTION_COLUMNS)
    .union(
      tenantDb
        .selectFrom('pullRequests')
        .innerJoin(
          'repositories',
          'pullRequests.repositoryId',
          'repositories.id',
        )
        .where(prInTeam(teamId, 'prCreatedAt'))
        .select(REPOSITORY_OPTION_COLUMNS),
    )
    .orderBy('owner')
    .orderBy('repo')
    .execute()
}

/** 選んだ repository に流れが 2 つ以上あるときだけ、その流れを返す */
export const listCycleTimeReleaseStreams = async (
  organizationId: OrganizationId,
  repositoryId: string | null,
): Promise<ReleaseStreamFilterOption[]> =>
  repositoryId === null
    ? []
    : await listReleaseStreamFilterOptions(
        getTenantDb(organizationId),
        repositoryId,
      )
