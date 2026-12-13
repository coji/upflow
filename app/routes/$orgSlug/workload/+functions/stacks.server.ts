import { sql } from 'kysely'
import { jsonArrayFrom } from 'kysely/helpers/sqlite'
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
} from '~/app/services/pr-query/conditions.server'
import {
  membershipActiveAt,
  prInTeam,
} from '~/app/services/pr-query/team-scope.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export const getOpenPullRequests = async (
  organizationId: OrganizationId,
  teamId: string | null | undefined,
  now: string,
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
    .where(prInTeam(teamId, { now }))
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
  now: string,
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
    .where(prInTeam(teamId, { now }))
    .where(excludeBots)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
}

/**
 * The selected team's people at `now`: everyone with an active membership in
 * the team, whatever the role. A login appears once per active membership.
 * Empty with no team selected.
 */
export const getTeamPeople = async (
  organizationId: OrganizationId,
  teamId: string | null | undefined,
  now: string,
) => {
  if (teamId == null) return []
  return await getTenantDb(organizationId)
    .selectFrom('teamMemberships')
    .where('teamMemberships.teamId', '=', teamId)
    .where(membershipActiveAt(sql.val(now)))
    .select(['teamMemberships.login', 'teamMemberships.role'])
    .execute()
}

/**
 * Pending review requests on every open PR the filters keep, whichever team
 * the PR belongs to, so the selected team's people show their whole load.
 * `prInSelectedTeam` tells whether the PR is the selected team's (always true
 * with no team selected). With a team selected, `prTeamNames` lists the teams
 * the PR belongs to now (empty when none).
 */
export const getPendingReviewAssignments = async (
  organizationId: OrganizationId,
  teamId: string | null | undefined,
  now: string,
  normalizedPatterns: readonly PrFilterPattern[] = [],
  hideDrafts = false,
  prTypes: readonly PrType[] = DEFAULT_ALLOWED_PR_TYPES,
) => {
  const tenantDb = getTenantDb(organizationId)
  const rows = await tenantDb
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
    .select((eb) => [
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
      prInTeam(teamId, { now })(eb).as('prInSelectedTeam'),
    ])
    .$if(teamId != null, (qb) =>
      qb.select((eb) =>
        jsonArrayFrom(
          eb
            .selectFrom('teams')
            .select('teams.name')
            .where((teb) => prInTeam(teb.ref('teams.id'), { now })(teb))
            .orderBy('teams.displayOrder')
            .orderBy('teams.name'),
        ).as('prTeams'),
      ),
    )
    .execute()

  return rows.map(({ prInSelectedTeam, prTeams, ...row }) => ({
    ...row,
    prInSelectedTeam: Boolean(prInSelectedTeam),
    prTeamNames: prTeams?.map((t) => t.name) ?? [],
  }))
}

/**
 * オープンPRに対して実際に提出されたレビュー履歴（Bot の reviewer は除外）。
 * Popover で reviewer ごとの state を表示するのと、バケット分類の両方で使う。
 */
export const getOpenPullRequestReviews = async (
  organizationId: OrganizationId,
  teamId: string | null | undefined,
  now: string,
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
    .where(prInTeam(teamId, { now }))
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
