import { sql } from 'kysely'
import {
  excludePrTitleFilters,
  filterPrTypes,
  hiddenPrBreakdown,
  type HiddenPrBreakdownInput,
  type HiddenPrBreakdownRow,
} from '~/app/services/pr-query/conditions.server'
import { prInTeam } from '~/app/services/pr-query/team-scope.server'
import {
  type PrScope,
  scopedPullRequests,
  visiblePullRequests,
} from '~/app/services/pr-query/scope.server'
import { getTenantDb } from '~/app/services/tenant-db.server'

/**
 * Review requests and when each was first resolved. Rooted at the reviewers,
 * so bot-authored PRs are not excluded here.
 */
export const getQueueHistoryRawData = async (
  scope: PrScope,
  sinceDate: string,
) => {
  const tenantDb = getTenantDb(scope.organizationId)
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
    .leftJoin(
      (eb) =>
        eb
          .selectFrom('pullRequestReviews')
          .select([
            'pullRequestReviews.pullRequestNumber',
            'pullRequestReviews.repositoryId',
            'pullRequestReviews.reviewer',
            sql<string>`min(pull_request_reviews.submitted_at)`.as(
              'firstResolvedAt',
            ),
          ])
          .where('pullRequestReviews.state', 'in', [
            'APPROVED',
            'CHANGES_REQUESTED',
          ])
          .groupBy([
            'pullRequestReviews.pullRequestNumber',
            'pullRequestReviews.repositoryId',
            'pullRequestReviews.reviewer',
          ])
          .as('resolvedReview'),
      (join) =>
        join
          .onRef(
            'resolvedReview.pullRequestNumber',
            '=',
            'pullRequestReviewers.pullRequestNumber',
          )
          .onRef(
            'resolvedReview.repositoryId',
            '=',
            'pullRequestReviewers.repositoryId',
          )
          .onRef(
            'resolvedReview.reviewer',
            '=',
            'pullRequestReviewers.reviewer',
          ),
    )
    .where('pullRequestReviewers.requestedAt', 'is not', null)
    .where('pullRequestReviewers.requestedAt', '<=', new Date().toISOString())
    .where(({ or, eb }) =>
      or([
        eb('resolvedReview.firstResolvedAt', 'is', null),
        eb('resolvedReview.firstResolvedAt', '>=', sinceDate),
      ]),
    )
    .where(({ or, eb }) =>
      or([
        eb('pullRequests.mergedAt', 'is', null),
        eb('pullRequests.mergedAt', '>=', sinceDate),
      ]),
    )
    .where(prInTeam(scope.teamId, 'prCreatedAt'))
    .where(excludePrTitleFilters(scope.filter.normalizedPatterns))
    .where(filterPrTypes(scope.filter.prTypes))
    .select([
      'pullRequestReviewers.requestedAt',
      'resolvedReview.firstResolvedAt as resolvedAt',
      'pullRequests.mergedAt',
      'pullRequests.closedAt',
    ])
    .execute()
}

export const getWipCycleRawData = async (scope: PrScope, sinceDate: string) =>
  await visiblePullRequests(scope)
    .where('pullRequests.mergedAt', 'is not', null)
    .where('pullRequests.reviewTime', 'is not', null)
    .where('pullRequests.mergedAt', '>=', sinceDate)
    .leftJoin('pullRequestFeedbacks', (join) =>
      join
        .onRef(
          'pullRequestFeedbacks.pullRequestNumber',
          '=',
          'pullRequests.number',
        )
        .onRef(
          'pullRequestFeedbacks.repositoryId',
          '=',
          'pullRequests.repositoryId',
        ),
    )
    .select([
      'pullRequests.author',
      'pullRequests.number',
      'pullRequests.repositoryId',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.repo',
      'pullRequests.reviewTime',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.mergedAt',
      'pullRequests.additions',
      'pullRequests.deletions',
      'pullRequests.complexity',
      'pullRequests.complexityReason',
      'pullRequests.riskAreas',
      'companyGithubUsers.displayName as authorDisplayName',
      'pullRequestFeedbacks.correctedComplexity',
    ])
    .execute()

export const getPRSizeDistribution = async (
  scope: PrScope,
  sinceDate: string,
) =>
  await visiblePullRequests(scope)
    .where('pullRequests.mergedAt', 'is not', null)
    .where('pullRequests.mergedAt', '>=', sinceDate)
    .where('pullRequests.additions', 'is not', null)
    .where('pullRequests.deletions', 'is not', null)
    .leftJoin('pullRequestFeedbacks', (join) =>
      join
        .onRef(
          'pullRequestFeedbacks.pullRequestNumber',
          '=',
          'pullRequests.number',
        )
        .onRef(
          'pullRequestFeedbacks.repositoryId',
          '=',
          'pullRequests.repositoryId',
        ),
    )
    .select([
      'pullRequests.number',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.repo',
      'pullRequests.author',
      'pullRequests.additions',
      'pullRequests.deletions',
      'pullRequests.changedFiles',
      'pullRequests.reviewTime',
      'pullRequests.pickupTime',
      'pullRequests.complexity',
      'pullRequests.complexityReason',
      'pullRequests.riskAreas',
      'companyGithubUsers.displayName as authorDisplayName',
      'pullRequestFeedbacks.correctedComplexity',
    ])
    .execute()

export const countWipCyclePullRequests = async (
  scope: PrScope,
  sinceDate: string,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  await scopedPullRequests(scope)
    .where('pullRequests.mergedAt', 'is not', null)
    .where('pullRequests.reviewTime', 'is not', null)
    .where('pullRequests.mergedAt', '>=', sinceDate)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
