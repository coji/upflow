import { DEFAULT_TIMEZONE } from '~/app/libs/constants'
import { pipe, sortBy } from 'remeda'
import { diffInDays } from '~/app/libs/business-hours'
import {
  hiddenPrBreakdown,
  type HiddenPrBreakdownInput,
  type HiddenPrBreakdownRow,
} from '~/app/services/pr-query/conditions.server'
import {
  type DateTimeRange,
  type PrScope,
  scopedPullRequests,
  visiblePullRequests,
} from '~/app/services/pr-query/scope.server'

export const getMergedPullRequestReport = async (
  scope: PrScope,
  range: DateTimeRange,
  {
    objective,
    businessDaysOnly,
    timezone = DEFAULT_TIMEZONE,
  }: { objective: number; businessDaysOnly: boolean; timezone?: string },
) => {
  const pullrequests = await visiblePullRequests(scope)
    .where('mergedAt', '>=', range.from)
    .where('mergedAt', '<=', range.to)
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
      'pullRequests.repo',
      'pullRequests.number',
      'pullRequests.repositoryId',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.firstCommittedAt',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.firstReviewedAt',
      'pullRequests.mergedAt',
      'companyGithubUsers.displayName as authorDisplayName',
      'pullRequests.complexity',
      'pullRequests.complexityReason',
      'pullRequests.riskAreas',
      'pullRequestFeedbacks.correctedComplexity',
      'pullRequestFeedbacks.reason',
      'pullRequestFeedbacks.feedbackBy',
      'pullRequestFeedbacks.feedbackByLogin',
      'pullRequestFeedbacks.updatedAt as feedbackAt',
    ])
    .execute()

  return pipe(
    pullrequests.map((pr) => {
      const createAndMergeDiff = pr.mergedAt
        ? diffInDays(
            pr.firstCommittedAt ?? pr.pullRequestCreatedAt,
            pr.mergedAt,
            businessDaysOnly,
            timezone,
          )
        : null
      const achievement =
        createAndMergeDiff !== null ? createAndMergeDiff < objective : false
      return {
        ...pr,
        createAndMergeDiff,
        achievement,
      }
    }),
    sortBy((pr) => (pr.createAndMergeDiff ? -pr.createAndMergeDiff : 0)),
  )
}

export const countMergedPullRequests = (
  scope: PrScope,
  range: DateTimeRange,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  scopedPullRequests(scope)
    .where('mergedAt', '>=', range.from)
    .where('mergedAt', '<=', range.to)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
