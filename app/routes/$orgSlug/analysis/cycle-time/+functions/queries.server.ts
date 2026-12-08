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
}

const cycleTimeBase = ({
  organizationId,
  basis,
  sinceDate,
  untilDate,
  teamId,
  repositoryId,
}: CycleTimeQuery) => {
  const eventColumn =
    basis === 'merge' ? 'pullRequests.mergedAt' : 'pullRequests.releasedAt'
  return getTenantDb(organizationId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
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
    .$if(teamId != null, (qb) =>
      qb.where('repositories.teamId', '=', teamId as string),
    )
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
): Promise<CycleTimeRawRow[]> =>
  await cycleTimeBase(query)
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
    ])
    .execute()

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

export const listCycleTimeRepositories = async (
  organizationId: OrganizationId,
  teamId?: string | null,
): Promise<CycleTimeRepositoryOption[]> =>
  await getTenantDb(organizationId)
    .selectFrom('repositories')
    .$if(teamId != null, (qb) => qb.where('teamId', '=', teamId as string))
    .select(['id', 'owner', 'repo'])
    .orderBy('owner')
    .orderBy('repo')
    .execute()
