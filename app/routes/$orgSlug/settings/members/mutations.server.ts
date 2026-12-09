import { AppError } from '~/app/libs/app-error'
import { isOrgOwner, type MemberRole } from '~/app/libs/member-role'
import { db } from '~/app/services/db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

interface Actor {
  id: string
  role: MemberRole
}

export const changeMemberRole = async (
  memberId: string,
  organizationId: OrganizationId,
  role: MemberRole,
  actor: Actor,
) => {
  if (memberId === actor.id) {
    throw new AppError((o) => m.members_cannot_change_own_role({}, o))
  }
  if (role === 'owner' && !isOrgOwner(actor.role)) {
    throw new AppError((o) => m.members_owner_only_grant({}, o))
  }

  const target = await db
    .selectFrom('members')
    .select(['id', 'role'])
    .where('id', '=', memberId)
    .where('organizationId', '=', organizationId)
    .executeTakeFirst()
  if (!target) {
    throw new AppError((o) => m.members_not_found({}, o))
  }

  if (target.role === 'owner') {
    if (!isOrgOwner(actor.role)) {
      throw new AppError((o) => m.members_owner_only_change_owner({}, o))
    }
    const ownerCount = await db
      .selectFrom('members')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('organizationId', '=', organizationId)
      .where('role', '=', 'owner')
      .executeTakeFirstOrThrow()
    if (ownerCount.count <= 1) {
      throw new AppError((o) => m.members_sole_owner_role({}, o))
    }
  }

  await db
    .updateTable('members')
    .set({ role })
    .where('id', '=', memberId)
    .where('organizationId', '=', organizationId)
    .execute()
}

export const removeMember = async (
  memberId: string,
  organizationId: OrganizationId,
  actor: Actor,
) => {
  if (memberId === actor.id) {
    throw new AppError((o) => m.members_cannot_remove_yourself({}, o))
  }

  const member = await db
    .selectFrom('members')
    .select(['id', 'role'])
    .where('id', '=', memberId)
    .where('organizationId', '=', organizationId)
    .executeTakeFirst()
  if (!member) return

  if (member.role === 'owner') {
    if (!isOrgOwner(actor.role)) {
      throw new AppError((o) => m.members_owner_only_remove_owner({}, o))
    }
    const ownerCount = await db
      .selectFrom('members')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('organizationId', '=', organizationId)
      .where('role', '=', 'owner')
      .executeTakeFirstOrThrow()
    if (ownerCount.count <= 1) {
      throw new AppError((o) => m.members_sole_owner_remove({}, o))
    }
  }

  await db
    .deleteFrom('members')
    .where('id', '=', memberId)
    .where('organizationId', '=', organizationId)
    .execute()
}
