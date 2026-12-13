import { DEFAULT_TIMEZONE } from '~/app/libs/constants'
import { pipe, sortBy } from 'remeda'
import { diffInDays } from '~/app/libs/business-hours'
import dayjs from '~/app/libs/dayjs'
import {
  hiddenPrBreakdown,
  type HiddenPrBreakdownInput,
  type HiddenPrBreakdownRow,
} from '~/app/services/pr-query/conditions.server'
import {
  type PrScope,
  type ScopedPullRequestQuery,
  scopedPullRequests,
  visiblePullRequests,
} from '~/app/services/pr-query/scope.server'

/** Open PRs created at or before `createdBy`. */
const openCreatedBy = (qb: ScopedPullRequestQuery, createdBy: string) =>
  qb
    .where('pullRequestCreatedAt', '<=', createdBy)
    .where('mergedAt', 'is', null)
    .where('state', '=', 'open')

export const getOngoingPullRequestReport = async (
  scope: PrScope,
  createdBy: string,
  {
    businessDaysOnly,
    timezone = DEFAULT_TIMEZONE,
  }: { businessDaysOnly: boolean; timezone?: string },
) => {
  const pullrequests = await openCreatedBy(
    visiblePullRequests(scope),
    createdBy,
  )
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
    .orderBy('pullRequestCreatedAt', 'desc')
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

  const now = dayjs.utc().toISOString()

  return pipe(
    pullrequests.map((pr) => {
      const startDate = pr.firstCommittedAt ?? pr.pullRequestCreatedAt
      return {
        ...pr,
        createAndNowDiff: diffInDays(
          startDate,
          now,
          businessDaysOnly,
          timezone,
        ),
      }
    }),
    sortBy((pr) => (pr.createAndNowDiff ? -pr.createAndNowDiff : 0)),
  )
}

export const countOngoingPullRequests = (
  scope: PrScope,
  createdBy: string,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  openCreatedBy(scopedPullRequests(scope), createdBy)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
