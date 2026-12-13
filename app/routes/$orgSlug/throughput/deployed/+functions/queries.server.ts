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
  type ScopedPullRequestQuery,
  scopedPullRequests,
  visiblePullRequests,
} from '~/app/services/pr-query/scope.server'
import {
  joinChosenReleaseStream,
  listReleaseStreamFilterOptions,
  type ReleaseStreamFilterOption,
} from '~/app/services/release-streams.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export interface DeployedRange extends DateTimeRange {
  /** リリースの流れ。指定するとその流れに属する PR を、流れのリリース時刻で数える */
  releaseStreamId: string | null
}

const releasedAtColumn = (releaseStreamId: string | null) =>
  releaseStreamId === null
    ? ('pullRequests.releasedAt' as const)
    : ('pullRequestReleaseStreams.releasedAt' as const)

const releasedIn = (qb: ScopedPullRequestQuery, range: DeployedRange) => {
  const releasedAt = releasedAtColumn(range.releaseStreamId)
  return qb
    .leftJoin(
      'pullRequestReleaseStreams',
      joinChosenReleaseStream(range.releaseStreamId),
    )
    .where(releasedAt, 'is not', null)
    .where(releasedAt, '>=', range.from)
    .where(releasedAt, '<=', range.to)
}

export const getDeployedPullRequestReport = async (
  scope: PrScope,
  range: DeployedRange,
  {
    objective,
    businessDaysOnly,
    timezone = DEFAULT_TIMEZONE,
  }: { objective: number; businessDaysOnly: boolean; timezone?: string },
) => {
  const { releaseStreamId } = range
  const pullrequests = await releasedIn(visiblePullRequests(scope), range)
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
      'pullRequests.releasedAt',
      'pullRequestReleaseStreams.releasedAt as streamReleasedAt',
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
    pullrequests.map(({ streamReleasedAt, ...row }) => {
      const pr =
        releaseStreamId === null
          ? row
          : { ...row, releasedAt: streamReleasedAt }
      const createAndDeployDiff = pr.releasedAt
        ? diffInDays(
            pr.firstCommittedAt ?? pr.pullRequestCreatedAt,
            pr.releasedAt,
            businessDaysOnly,
            timezone,
          )
        : null
      const deployTime =
        pr.mergedAt && pr.releasedAt
          ? diffInDays(pr.mergedAt, pr.releasedAt, businessDaysOnly, timezone)
          : null
      const achievement =
        createAndDeployDiff !== null ? createAndDeployDiff < objective : false
      return {
        ...pr,
        createAndDeployDiff,
        deployTime,
        achievement,
      }
    }),
    sortBy((pr) => (pr.createAndDeployDiff ? -pr.createAndDeployDiff : 0)),
  )
}

export const countDeployedPullRequests = (
  scope: PrScope,
  range: DeployedRange,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  releasedIn(scopedPullRequests(scope), range)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()

/** 流れが 2 つ以上ある repository の流れ (Deployed の絞り込みの選択肢) */
export const listDeployedReleaseStreams = async (
  organizationId: OrganizationId,
): Promise<ReleaseStreamFilterOption[]> =>
  await listReleaseStreamFilterOptions(getTenantDb(organizationId))
