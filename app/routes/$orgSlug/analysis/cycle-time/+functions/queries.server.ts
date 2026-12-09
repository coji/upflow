import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import type { PrType } from '~/app/libs/pr-type'
import {
  DEFAULT_ALLOWED_PR_TYPES,
  excludeBots,
  excludePrTitleFilters,
  hiddenPrBreakdown,
  type HiddenPrBreakdownInput,
  type HiddenPrBreakdownRow,
  filterPrTypes,
} from '~/app/libs/tenant-query.server'
import { prInTeam } from '~/app/libs/team-scope.server'
import { releaseTimesForStream } from '~/app/services/pr-analysis/cycletime'
import {
  listReleaseStreamFilterOptions,
  type ReleaseStreamFilterOption,
} from '~/app/services/release-streams.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import type { Basis, CycleTimeRawRow } from './aggregate'

export interface CycleTimeQuery {
  organizationId: OrganizationId
  /** merge 基準なら mergedAt、release 基準なら releasedAt で期間を切る */
  basis: Basis
  sinceDate: string
  /** null なら上限なし (今の期間) */
  untilDate: string | null
  teamId?: string | null
  repositoryId?: string | null
  /**
   * リリースの流れ。指定するとその流れに属する PR だけにし、リリース時刻・Deploy Time・
   * Total Time を流れのリリース時刻で数える。呼び出し側で repositoryId の流れか確かめること。
   */
  releaseStreamId?: string | null
}

const cycleTimeBase = ({
  organizationId,
  basis,
  sinceDate,
  untilDate,
  teamId,
  repositoryId,
  releaseStreamId,
}: CycleTimeQuery) => {
  const eventColumn =
    basis === 'merge'
      ? 'pullRequests.mergedAt'
      : releaseStreamId != null
        ? 'pullRequestReleaseStreams.releasedAt'
        : 'pullRequests.releasedAt'
  return getTenantDb(organizationId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('pullRequestReleaseStreams', (join) =>
      join
        .onRef(
          'pullRequestReleaseStreams.repositoryId',
          '=',
          'pullRequests.repositoryId',
        )
        .onRef(
          'pullRequestReleaseStreams.pullRequestNumber',
          '=',
          'pullRequests.number',
        )
        // 流れを選んでいなければ何にも合わない条件にして、行を増やさない
        .on(
          'pullRequestReleaseStreams.releaseStreamId',
          '=',
          releaseStreamId ?? '',
        ),
    )
    .$if(releaseStreamId != null, (qb) =>
      qb.where('pullRequestReleaseStreams.releaseStreamId', 'is not', null),
    )
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequests.author']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where(eventColumn, 'is not', null)
    .where(eventColumn, '>=', sinceDate)
    .$if(untilDate !== null, (qb) =>
      qb.where(eventColumn, '<', untilDate as string),
    )
    .where(prInTeam(teamId, 'prCreatedAt'))
    .$if(repositoryId != null, (qb) =>
      qb.where('pullRequests.repositoryId', '=', repositoryId as string),
    )
    .where(excludeBots)
}

/**
 * 期間内に merge (release 基準なら release) された PR。段階ごとの日数は
 * crawl が保存した値 (暦日) をそのまま使う。
 */
export const getCycleTimeRawData = async (
  query: CycleTimeQuery,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
): Promise<CycleTimeRawRow[]> => {
  const rows = await cycleTimeBase(query)
    .where(excludePrTitleFilters(normalizedPatterns))
    .where(filterPrTypes(prTypes))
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
  query: CycleTimeQuery,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  await cycleTimeBase(query)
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
