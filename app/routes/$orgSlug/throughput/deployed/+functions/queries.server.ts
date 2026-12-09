import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import { pipe, sortBy } from 'remeda'
import { diffInDays } from '~/app/libs/business-hours'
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
import {
  listReleaseStreamFilterOptions,
  type ReleaseStreamFilterOption,
} from '~/app/services/release-streams.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

const releasedAtColumn = (releaseStreamId: string | null) =>
  releaseStreamId === null
    ? ('pullRequests.releasedAt' as const)
    : ('pullRequestReleaseStreams.releasedAt' as const)

export const getDeployedPullRequestReport = async (
  organizationId: OrganizationId,
  fromDateTime: string | null,
  toDateTime: string | null,
  objective: number,
  teamId?: string | null,
  businessDaysOnly = true,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
  /** リリースの流れ。指定するとその流れに属する PR を、流れのリリース時刻で数える */
  releaseStreamId: string | null = null,
) => {
  const tenantDb = getTenantDb(organizationId)
  const pullrequests = await tenantDb
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequests.author']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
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
    .where(releasedAtColumn(releaseStreamId), 'is not', null)
    .$if(fromDateTime !== null, (qb) =>
      qb.where(releasedAtColumn(releaseStreamId), '>=', fromDateTime),
    )
    .$if(toDateTime !== null, (qb) =>
      qb.where(releasedAtColumn(releaseStreamId), '<=', toDateTime),
    )
    .where(prInTeam(teamId, 'prCreatedAt'))
    .where(excludeBots)
    .where(excludePrTitleFilters(normalizedPatterns))
    .where(filterPrTypes(prTypes))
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
          )
        : null
      const deployTime =
        pr.mergedAt && pr.releasedAt
          ? diffInDays(pr.mergedAt, pr.releasedAt, businessDaysOnly)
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

export const countDeployedPullRequests = async (
  organizationId: OrganizationId,
  fromDateTime: string | null,
  toDateTime: string | null,
  teamId: string | null | undefined,
  breakdown: HiddenPrBreakdownInput,
  releaseStreamId: string | null = null,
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
    .where(releasedAtColumn(releaseStreamId), 'is not', null)
    .$if(fromDateTime !== null, (qb) =>
      qb.where(releasedAtColumn(releaseStreamId), '>=', fromDateTime),
    )
    .$if(toDateTime !== null, (qb) =>
      qb.where(releasedAtColumn(releaseStreamId), '<=', toDateTime),
    )
    .where(prInTeam(teamId, 'prCreatedAt'))
    .where(excludeBots)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
}

/** 流れが 2 つ以上ある repository の流れ (Deployed の絞り込みの選択肢) */
export const listDeployedReleaseStreams = async (
  organizationId: OrganizationId,
): Promise<ReleaseStreamFilterOption[]> =>
  await listReleaseStreamFilterOptions(getTenantDb(organizationId))
