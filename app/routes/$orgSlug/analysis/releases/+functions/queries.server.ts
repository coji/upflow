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

interface ReleasedPrQuery {
  organizationId: OrganizationId
  sinceDate: string
  teamId?: string | null
  repositoryId?: string | null
}

const releasedPrBase = ({
  organizationId,
  sinceDate,
  teamId,
  repositoryId,
}: ReleasedPrQuery) =>
  getTenantDb(organizationId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequests.author']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where('pullRequests.releasedAt', 'is not', null)
    .where('pullRequests.releasedAt', '>=', sinceDate)
    .$if(teamId != null, (qb) =>
      qb.where('repositories.teamId', '=', teamId as string),
    )
    .$if(repositoryId != null, (qb) =>
      qb.where('pullRequests.repositoryId', '=', repositoryId as string),
    )
    .where(excludeBots)

/**
 * `sinceDate` 以降にリリースされた PR。段階ごとの日数は crawl が保存した値
 * (暦日) をそのまま使う。
 */
export const getReleasedPrRows = async (
  query: ReleasedPrQuery,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
) => {
  const rows = await releasedPrBase(query)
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
      'pullRequests.mergedAt',
      'pullRequests.releasedAt',
      'pullRequests.codingTime',
      'pullRequests.pickupTime',
      'pullRequests.reviewTime',
      'pullRequests.deployTime',
      'pullRequests.totalTime',
    ])
    .execute()
  // where で releasedAt is not null を課しているが、型には残るので絞り直す
  return rows.flatMap((r) =>
    r.releasedAt === null ? [] : [{ ...r, releasedAt: r.releasedAt }],
  )
}

export const countReleasedPullRequests = async (
  query: ReleasedPrQuery,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  await releasedPrBase(query)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()

export const listReleaseRepositories = async (
  organizationId: OrganizationId,
  teamId?: string | null,
) =>
  await getTenantDb(organizationId)
    .selectFrom('repositories')
    .$if(teamId != null, (qb) => qb.where('teamId', '=', teamId as string))
    .select(['id', 'owner', 'repo'])
    .orderBy('owner')
    .orderBy('repo')
    .execute()
