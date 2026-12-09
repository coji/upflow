import { type Expression, type ExpressionBuilder, sql } from 'kysely'
import type * as TenantDB from '~/app/services/tenant-type'

/**
 * Which moment's team membership decides a PR's team. Aggregate screens use
 * the membership when the PR was created, so a later reorganization does not
 * rewrite past numbers. Review Stacks uses today's membership: `now` is an
 * ISO 8601 UTC string from the caller.
 */
export type TeamScopeAt = 'prCreatedAt' | { now: string }

/** Why a PR has its teams: its author's membership, or its repository. */
export type PrTeamSource = 'membership' | 'repository'

type PrExpressionBuilder = ExpressionBuilder<
  TenantDB.DB,
  'pullRequests' | 'repositories'
>

/**
 * A membership is active at `t` when `effectiveFrom <= t < effectiveTo`, with
 * NULL meaning unbounded on that side.
 */
export function membershipActiveAt(t: Expression<string>) {
  return (eb: ExpressionBuilder<TenantDB.DB, 'teamMemberships'>) =>
    eb.and([
      eb.or([
        eb('teamMemberships.effectiveFrom', 'is', null),
        eb('teamMemberships.effectiveFrom', '<=', t),
      ]),
      eb.or([
        eb('teamMemberships.effectiveTo', 'is', null),
        eb('teamMemberships.effectiveTo', '>', t),
      ]),
    ])
}

const PR_ASSIGNING_ROLES: readonly TenantDB.TeamMemberships['role'][] = [
  'leader',
  'member',
]

/** The author's leader or member memberships, in any team, active at `at`. */
function assigningMemberships(eb: PrExpressionBuilder, at: TeamScopeAt) {
  const t =
    at === 'prCreatedAt'
      ? eb.ref('pullRequests.pullRequestCreatedAt')
      : eb.val(at.now)
  return (
    eb
      .selectFrom('teamMemberships')
      .select('teamMemberships.id')
      // login is the left operand so its COLLATE NOCASE (and its index) applies
      .whereRef('teamMemberships.login', '=', 'pullRequests.author')
      .where('teamMemberships.role', 'in', [...PR_ASSIGNING_ROLES])
      .where(membershipActiveAt(t))
  )
}

function belongsTo(
  eb: PrExpressionBuilder,
  teamId: string | Expression<string>,
  at: TeamScopeAt,
) {
  return eb.or([
    eb.exists(
      assigningMemberships(eb, at).where('teamMemberships.teamId', '=', teamId),
    ),
    eb.and([
      eb('repositories.teamId', '=', teamId),
      eb.not(eb.exists(assigningMemberships(eb, at))),
    ]),
  ])
}

/**
 * A PR belongs to team T at time t when its author has an active leader or
 * member membership in T at t, or, if the author has no such membership in
 * any team at t, when its repository is assigned to T. Observers never pull
 * a PR into a team. Active is defined by `membershipActiveAt`.
 *
 * With no team selected (`teamId` null) every PR passes. `teamId` may also be
 * a column such as `teams.id`, to list every team a PR belongs to. The query
 * must join `pullRequests` and `repositories`.
 */
export function prInTeam(
  teamId: string | Expression<string> | null | undefined,
  at: TeamScopeAt,
) {
  return (eb: PrExpressionBuilder) =>
    teamId == null ? eb.lit(true) : belongsTo(eb, teamId, at)
}

/**
 * The names of the teams `prInTeam` puts the PR in, joined with ", " in
 * display order, or NULL when it is in none. Select it with
 * `.select((eb) => prTeamNames(at)(eb).as(...))`.
 */
export function prTeamNames(at: TeamScopeAt) {
  return (eb: PrExpressionBuilder) =>
    eb
      .selectFrom('teams')
      .where((teb) => belongsTo(teb, teb.ref('teams.id'), at))
      .select((teb) =>
        teb.fn
          .agg<string | null>('group_concat', ['teams.name', sql.lit(', ')])
          .orderBy('teams.displayOrder')
          .orderBy('teams.name')
          .as('names'),
      )
}

/**
 * Which branch of `prInTeam` gave the PR its teams, or NULL when it is in no
 * team.
 */
export function prTeamSource(at: TeamScopeAt) {
  return (eb: PrExpressionBuilder) =>
    eb
      .case()
      .when(eb.exists(assigningMemberships(eb, at)))
      .then(sql.lit<PrTeamSource>('membership'))
      .when('repositories.teamId', 'is not', null)
      .then(sql.lit<PrTeamSource>('repository'))
      .else(null)
      .end()
}
