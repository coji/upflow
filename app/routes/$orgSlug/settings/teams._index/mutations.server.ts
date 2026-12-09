import { sql } from 'kysely'
import { AppError } from '~/app/libs/app-error'
import type { TeamRole } from '~/app/libs/team-roles'
import { membershipActiveAt } from '~/app/libs/team-scope.server'
import { excludeBots } from '~/app/libs/tenant-query.server'
import { m } from '~/app/paraglide/messages'
import { clearOrgCache } from '~/app/services/cache.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export const addTeam = async (params: {
  organizationId: OrganizationId
  name: string
  displayOrder: number
  personalLimit?: number
}) => {
  const tenantDb = getTenantDb(params.organizationId)
  await tenantDb
    .insertInto('teams')
    .values({
      id: crypto.randomUUID(),
      name: params.name,
      displayOrder: params.displayOrder,
      personalLimit: params.personalLimit,
    })
    .execute()
  clearOrgCache(params.organizationId)
}

export const updateTeam = async (params: {
  organizationId: OrganizationId
  id: string
  name: string
  displayOrder: number
  personalLimit: number
}) => {
  const tenantDb = getTenantDb(params.organizationId)
  await tenantDb
    .updateTable('teams')
    .set({
      name: params.name,
      displayOrder: params.displayOrder,
      personalLimit: params.personalLimit,
    })
    .where('id', '=', params.id)
    .execute()
  clearOrgCache(params.organizationId)
}

export const deleteTeam = async (
  organizationId: OrganizationId,
  id: string,
) => {
  const tenantDb = getTenantDb(organizationId)
  await tenantDb.deleteFrom('teams').where('id', '=', id).execute()
  clearOrgCache(organizationId)
}

const membershipNotFound = () =>
  new AppError((o) => m.teams_members_error_not_found({}, o))

/**
 * Adds `login` to the team from `effectiveFrom`, open-ended. A person may be in
 * several teams at once but holds at most one membership per team at any
 * moment, so a period overlapping an existing one in the same team is
 * rejected. The start may not be later than `now`, so every new membership is
 * already in effect and shows up in the current list.
 */
export const addTeamMembership = async (params: {
  organizationId: OrganizationId
  teamId: string
  login: string
  role: TeamRole
  effectiveFrom: string
  now: string
}) => {
  if (params.effectiveFrom > params.now) {
    throw new AppError((o) => m.teams_members_error_future_start({}, o))
  }
  const tenantDb = getTenantDb(params.organizationId)
  const login = await tenantDb.transaction().execute(async (trx) => {
    const team = await trx
      .selectFrom('teams')
      .select('id')
      .where('id', '=', params.teamId)
      .executeTakeFirst()
    if (!team) {
      throw new AppError((o) => m.teams_members_error_team_not_found({}, o))
    }

    const user = await trx
      .selectFrom('companyGithubUsers')
      .select('companyGithubUsers.login')
      .where('companyGithubUsers.login', '=', params.login)
      .where(excludeBots)
      .executeTakeFirst()
    if (!user) {
      throw new AppError((o) => m.teams_members_error_user_not_found({}, o))
    }

    // [effectiveFrom, ∞) overlaps a non-empty [from, to) when to > effectiveFrom
    const overlapping = await trx
      .selectFrom('teamMemberships')
      .select('id')
      .where('teamId', '=', team.id)
      .where('login', '=', user.login)
      .where((eb) =>
        eb.or([
          eb('effectiveTo', 'is', null),
          eb.and([
            eb('effectiveTo', '>', params.effectiveFrom),
            eb.or([
              eb('effectiveFrom', 'is', null),
              eb('effectiveFrom', '<', eb.ref('effectiveTo')),
            ]),
          ]),
        ]),
      )
      .executeTakeFirst()
    if (overlapping) {
      throw new AppError((o) =>
        m.teams_members_error_already_member({ login: user.login }, o),
      )
    }

    await trx
      .insertInto('teamMemberships')
      .values({
        id: crypto.randomUUID(),
        teamId: team.id,
        login: user.login,
        role: params.role,
        effectiveFrom: params.effectiveFrom,
        effectiveTo: null,
      })
      .execute()
    return user.login
  })
  clearOrgCache(params.organizationId)
  return { login }
}

/**
 * Gives an active membership a new role from `now`. The current row ends at
 * `now` and a new row with the new role starts there, keeping any scheduled
 * end, so PRs created before the change keep the old role.
 */
export const changeTeamMembershipRole = async (params: {
  organizationId: OrganizationId
  membershipId: string
  role: TeamRole
  now: string
}) => {
  const tenantDb = getTenantDb(params.organizationId)
  const login = await tenantDb.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('teamMemberships')
      .selectAll()
      .where('id', '=', params.membershipId)
      .where(membershipActiveAt(sql.val(params.now)))
      .executeTakeFirst()
    if (!current) throw membershipNotFound()
    if (current.role === params.role) return current.login

    await trx
      .updateTable('teamMemberships')
      .set({ effectiveTo: params.now, updatedAt: params.now })
      .where('id', '=', current.id)
      .execute()
    await trx
      .insertInto('teamMemberships')
      .values({
        id: crypto.randomUUID(),
        teamId: current.teamId,
        login: current.login,
        role: params.role,
        effectiveFrom: params.now,
        effectiveTo: current.effectiveTo,
      })
      .execute()
    return current.login
  })
  clearOrgCache(params.organizationId)
  return { login }
}

/**
 * Ends an active membership at `effectiveTo` (the first moment the person is
 * out of the team). The row is kept. An end before the row's start leaves it
 * with an empty period, meaning it never applied.
 */
export const endTeamMembership = async (params: {
  organizationId: OrganizationId
  membershipId: string
  effectiveTo: string
  now: string
}) => {
  const tenantDb = getTenantDb(params.organizationId)
  const login = await tenantDb.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('teamMemberships')
      .select(['id', 'login', 'effectiveFrom'])
      .where('id', '=', params.membershipId)
      .where(membershipActiveAt(sql.val(params.now)))
      .executeTakeFirst()
    if (!current) throw membershipNotFound()

    const effectiveTo =
      current.effectiveFrom !== null &&
      params.effectiveTo < current.effectiveFrom
        ? current.effectiveFrom
        : params.effectiveTo
    await trx
      .updateTable('teamMemberships')
      .set({ effectiveTo, updatedAt: params.now })
      .where('id', '=', current.id)
      .execute()
    return current.login
  })
  clearOrgCache(params.organizationId)
  return { login }
}
