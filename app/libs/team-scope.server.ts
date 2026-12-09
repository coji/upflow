import type { ExpressionBuilder } from 'kysely'
import type * as TenantDB from '~/app/services/tenant-type'

/**
 * Which moment's team membership decides a PR's team. Aggregate screens use
 * the membership when the PR was created, so a later reorganization does not
 * rewrite past numbers. Review Stacks uses today's membership: `now` is an
 * ISO 8601 UTC string from the caller.
 */
export type TeamScopeAt = 'prCreatedAt' | { now: string }

const PR_ASSIGNING_ROLES: readonly TenantDB.TeamMemberships['role'][] = [
  'leader',
  'member',
]

/**
 * A PR belongs to team T at time t when its author has an active leader or
 * member membership in T at t, or, if the author has no such membership in
 * any team at t, when its repository is assigned to T. Observers never pull
 * a PR into a team. A membership is active at t when
 * `effectiveFrom <= t < effectiveTo`, with NULL meaning unbounded.
 *
 * With no team selected (`teamId` null) every PR passes. The query must join
 * `pullRequests` and `repositories`.
 */
export function prInTeam(teamId: string | null | undefined, at: TeamScopeAt) {
  return (
    eb: ExpressionBuilder<TenantDB.DB, 'pullRequests' | 'repositories'>,
  ) => {
    if (teamId == null) {
      return eb.lit(true)
    }
    const t =
      at === 'prCreatedAt'
        ? eb.ref('pullRequests.pullRequestCreatedAt')
        : eb.val(at.now)
    const assigningMemberships = () =>
      eb
        .selectFrom('teamMemberships')
        .select('teamMemberships.id')
        // login is the left operand so its COLLATE NOCASE (and its index) applies
        .whereRef('teamMemberships.login', '=', 'pullRequests.author')
        .where('teamMemberships.role', 'in', [...PR_ASSIGNING_ROLES])
        .where((sub) =>
          sub.or([
            sub('teamMemberships.effectiveFrom', 'is', null),
            sub('teamMemberships.effectiveFrom', '<=', t),
          ]),
        )
        .where((sub) =>
          sub.or([
            sub('teamMemberships.effectiveTo', 'is', null),
            sub('teamMemberships.effectiveTo', '>', t),
          ]),
        )

    return eb.or([
      eb.exists(
        assigningMemberships().where('teamMemberships.teamId', '=', teamId),
      ),
      eb.and([
        eb('repositories.teamId', '=', teamId),
        eb.not(eb.exists(assigningMemberships())),
      ]),
    ])
  }
}
