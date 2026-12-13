import { sql, type Transaction } from 'kysely'
import { AppError } from '~/app/libs/app-error'
import { isUniqueViolation } from '~/app/libs/db-utils'
import { membershipRun } from '~/app/libs/team-membership-run'
import type { TeamRole } from '~/app/libs/team-roles'
import { membershipActiveAt } from '~/app/services/pr-query/team-scope.server'
import { excludeBots } from '~/app/services/pr-query/conditions.server'
import { m } from '~/app/paraglide/messages'
import { clearOrgCache } from '~/app/services/cache.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type * as TenantDB from '~/app/services/tenant-type'
import type { OrganizationId } from '~/app/types/organization'

const rethrowDuplicateName = (error: unknown, name: string): never => {
  if (isUniqueViolation(error)) {
    throw new AppError((o) => m.teams_duplicate_name({ name }, o), {
      field: 'name',
    })
  }
  throw error
}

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
    .catch((e) => rethrowDuplicateName(e, params.name))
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
    .catch((e) => rethrowDuplicateName(e, params.name))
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
  const added = await tenantDb.transaction().execute(async (trx) => {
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
      .select(['companyGithubUsers.login', 'companyGithubUsers.displayName'])
      .where('companyGithubUsers.login', '=', params.login)
      .where(excludeBots)
      .executeTakeFirst()
    if (!user) {
      throw new AppError((o) => m.teams_members_error_user_not_found({}, o))
    }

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
    return { login: user.login, displayName: user.displayName }
  })
  clearOrgCache(params.organizationId)
  return added
}

/**
 * Gives an active membership a new role. Normally the current row ends at
 * `now` and a new row with the new role starts there, keeping any scheduled
 * end, so PRs created before the change keep the old role.
 *
 * A row that started at or after `correctableFrom` (the start of today in the
 * org's timezone) is a same-day slip, so it is corrected in place instead:
 * picking the wrong role and picking it back leaves no history behind. When
 * the corrected role equals the role of the row right before it, the two are
 * joined again.
 */
export const changeTeamMembershipRole = async (params: {
  organizationId: OrganizationId
  membershipId: string
  role: TeamRole
  now: string
  correctableFrom: string
}) => {
  const tenantDb = getTenantDb(params.organizationId)
  const result = await tenantDb.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('teamMemberships')
      .selectAll()
      .where('id', '=', params.membershipId)
      .where(membershipActiveAt(sql.val(params.now)))
      .executeTakeFirst()
    if (!current) throw membershipNotFound()
    const changed = {
      displayName: await displayNameOf(trx, current.login),
      from: current.role,
      to: params.role,
    }
    if (current.role === params.role) return changed

    const isSameDaySlip =
      current.effectiveFrom !== null &&
      current.effectiveFrom >= params.correctableFrom
    if (!isSameDaySlip) {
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
      return changed
    }

    const previous = membershipRun(
      await selectPeriods(trx, current.teamId, current.login),
      current,
    )[1]
    if (previous?.role === params.role) {
      await trx
        .updateTable('teamMemberships')
        .set({ effectiveTo: current.effectiveTo, updatedAt: params.now })
        .where('id', '=', previous.id)
        .execute()
      await trx
        .deleteFrom('teamMemberships')
        .where('id', '=', current.id)
        .execute()
    } else {
      await trx
        .updateTable('teamMemberships')
        .set({ role: params.role, updatedAt: params.now })
        .where('id', '=', current.id)
        .execute()
    }
    return changed
  })
  clearOrgCache(params.organizationId)
  return result
}

/**
 * Ends an active membership at `effectiveTo` (the first moment the person is
 * out of the team). Rows are kept. When `effectiveTo` falls before the last
 * role change, the earlier row of the run ends there and the later rows are
 * left with an empty period, meaning they never applied. An end before the
 * person joined the team is rejected.
 */
export const endTeamMembership = async (params: {
  organizationId: OrganizationId
  membershipId: string
  effectiveTo: string
  now: string
}) => {
  const tenantDb = getTenantDb(params.organizationId)
  const ended = await tenantDb.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('teamMemberships')
      .select(['id', 'teamId', 'login', 'role', 'effectiveFrom', 'effectiveTo'])
      .where('id', '=', params.membershipId)
      .where(membershipActiveAt(sql.val(params.now)))
      .executeTakeFirst()
    if (!current) throw membershipNotFound()

    const run = membershipRun(
      await selectPeriods(trx, current.teamId, current.login),
      current,
    )
    const joinedAt = run.at(-1)?.effectiveFrom ?? null
    if (joinedAt !== null && params.effectiveTo < joinedAt) {
      throw new AppError((o) => m.teams_members_error_end_before_start({}, o))
    }
    for (const row of run) {
      const endsHere =
        row.effectiveFrom === null || params.effectiveTo >= row.effectiveFrom
      await trx
        .updateTable('teamMemberships')
        .set({
          effectiveTo: endsHere ? params.effectiveTo : row.effectiveFrom,
          updatedAt: params.now,
        })
        .where('id', '=', row.id)
        .execute()
      if (endsHere) break
    }
    return { displayName: await displayNameOf(trx, current.login) }
  })
  clearOrgCache(params.organizationId)
  return ended
}

const displayNameOf = async (trx: Transaction<TenantDB.DB>, login: string) => {
  const user = await trx
    .selectFrom('companyGithubUsers')
    .select('displayName')
    .where('login', '=', login)
    .executeTakeFirst()
  return user?.displayName ?? login
}

const selectPeriods = (
  trx: Transaction<TenantDB.DB>,
  teamId: string,
  login: string,
) =>
  trx
    .selectFrom('teamMemberships')
    .select(['id', 'teamId', 'login', 'role', 'effectiveFrom', 'effectiveTo'])
    .where('teamId', '=', teamId)
    .where('login', '=', login)
    .execute()
