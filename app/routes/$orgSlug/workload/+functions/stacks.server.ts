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

export const getOpenPullRequests = async (
  organizationId: OrganizationId,
  teamId?: string | null,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  hideDrafts = false,
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
) => {
  const tenantDb = getTenantDb(organizationId)
  return await tenantDb
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequests.author']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where('pullRequests.mergedAt', 'is', null)
    .where('pullRequests.closedAt', 'is', null)
    .$if(teamId != null, (qb) =>
      qb.where('repositories.teamId', '=', teamId as string),
    )
    .where(excludeBots)
    .where(filterPrTypes(prTypes))
    .where(excludePrTitleFilters(normalizedPatterns))
    .$if(hideDrafts, (qb) => qb.where('pullRequests.isDraft', '=', 0))
    .select([
      'pullRequests.author',
      'pullRequests.number',
      'pullRequests.repositoryId',
      'pullRequests.repo',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.complexity',
      'pullRequests.isDraft',
      'companyGithubUsers.displayName as authorDisplayName',
    ])
    .execute()
}

export const countOpenPullRequests = async (
  organizationId: OrganizationId,
  teamId: string | null | undefined,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> => {
  const tenantDb = getTenantDb(organizationId)
  return await tenantDb
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequests.author']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where('pullRequests.mergedAt', 'is', null)
    .where('pullRequests.closedAt', 'is', null)
    .$if(teamId != null, (qb) =>
      qb.where('repositories.teamId', '=', teamId as string),
    )
    .where(excludeBots)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
}

export const getPendingReviewAssignments = async (
  organizationId: OrganizationId,
  teamId?: string | null,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  hideDrafts = false,
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
) => {
  const tenantDb = getTenantDb(organizationId)
  return await tenantDb
    .selectFrom('pullRequestReviewers')
    .innerJoin('pullRequests', (join) =>
      join
        .onRef(
          'pullRequestReviewers.pullRequestNumber',
          '=',
          'pullRequests.number',
        )
        .onRef(
          'pullRequestReviewers.repositoryId',
          '=',
          'pullRequests.repositoryId',
        ),
    )
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequestReviewers.reviewer']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where('pullRequests.mergedAt', 'is', null)
    .where('pullRequests.closedAt', 'is', null)
    .where('pullRequestReviewers.requestedAt', 'is not', null)
    .where(excludeBots)
    .where(filterPrTypes(prTypes))
    .where(excludePrTitleFilters(normalizedPatterns))
    .$if(hideDrafts, (qb) => qb.where('pullRequests.isDraft', '=', 0))
    .$if(teamId != null, (qb) =>
      qb.where('repositories.teamId', '=', teamId as string),
    )
    .select([
      'pullRequestReviewers.reviewer',
      'pullRequests.number',
      'pullRequests.repositoryId',
      'pullRequests.repo',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.author',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.complexity',
      'pullRequests.isDraft',
      'companyGithubUsers.displayName as reviewerDisplayName',
    ])
    .execute()
}

/**
 * オープンPRに対して実際に提出されたレビュー履歴（Bot の reviewer は除外）。
 * Popover で reviewer ごとの state を表示するのと、バケット分類の両方で使う。
 */
export const getOpenPullRequestReviews = async (
  organizationId: OrganizationId,
  teamId?: string | null,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  hideDrafts = false,
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
) => {
  const tenantDb = getTenantDb(organizationId)
  return await tenantDb
    .selectFrom('pullRequestReviews')
    .innerJoin('pullRequests', (join) =>
      join
        .onRef(
          'pullRequestReviews.pullRequestNumber',
          '=',
          'pullRequests.number',
        )
        .onRef(
          'pullRequestReviews.repositoryId',
          '=',
          'pullRequests.repositoryId',
        ),
    )
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequestReviews.reviewer']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where('pullRequests.mergedAt', 'is', null)
    .where('pullRequests.closedAt', 'is', null)
    .$if(teamId != null, (qb) =>
      qb.where('repositories.teamId', '=', teamId as string),
    )
    .where(excludeBots)
    .where(filterPrTypes(prTypes))
    .where(excludePrTitleFilters(normalizedPatterns))
    .$if(hideDrafts, (qb) => qb.where('pullRequests.isDraft', '=', 0))
    .select([
      'pullRequestReviews.pullRequestNumber as number',
      'pullRequestReviews.repositoryId',
      'pullRequestReviews.reviewer',
      'pullRequestReviews.state',
      'pullRequestReviews.submittedAt',
      'companyGithubUsers.displayName as reviewerDisplayName',
    ])
    .execute()
}
