import { sql } from 'kysely'
import { membershipActiveAt } from '~/app/libs/team-scope.server'
import { TEAM_ROLES } from '~/app/libs/team-roles'
import { excludeBots } from '~/app/libs/tenant-query.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

/**
 * Memberships active at `now`, leaders first, then by name. The display name
 * comes from the GitHub users list and falls back to the login.
 */
export const listCurrentTeamMemberships = async (
  organizationId: OrganizationId,
  now: string,
) => {
  const rows = await getTenantDb(organizationId)
    .selectFrom('teamMemberships')
    // teamMemberships.login is the left operand so its COLLATE NOCASE applies
    .leftJoin(
      'companyGithubUsers',
      'teamMemberships.login',
      'companyGithubUsers.login',
    )
    .where(membershipActiveAt(sql.val(now)))
    .select((eb) => [
      'teamMemberships.id',
      'teamMemberships.teamId',
      'teamMemberships.login',
      'teamMemberships.role',
      'teamMemberships.effectiveFrom',
      'teamMemberships.effectiveTo',
      eb.fn
        .coalesce('companyGithubUsers.displayName', 'teamMemberships.login')
        .as('displayName'),
    ])
    .execute()

  return rows.sort(
    (a, b) =>
      TEAM_ROLES.indexOf(a.role) - TEAM_ROLES.indexOf(b.role) ||
      a.displayName.localeCompare(b.displayName),
  )
}

export type CurrentTeamMembership = Awaited<
  ReturnType<typeof listCurrentTeamMemberships>
>[number]

/**
 * People who can be added to a team: every non-bot GitHub user, those allowed
 * to log in first, then by name.
 */
export const listMemberCandidates = (organizationId: OrganizationId) =>
  getTenantDb(organizationId)
    .selectFrom('companyGithubUsers')
    .where(excludeBots)
    .select(['companyGithubUsers.login', 'companyGithubUsers.displayName'])
    .orderBy('companyGithubUsers.isActive', 'desc')
    .orderBy('companyGithubUsers.displayName', 'asc')
    .execute()

export type MemberCandidate = Awaited<
  ReturnType<typeof listMemberCandidates>
>[number]
