import { nanoid } from 'nanoid'
import { AppError } from '~/app/libs/app-error'
import { isReservedSlug } from '~/app/libs/reserved-slugs'
import { db, sql, type DB } from '~/app/services/db.server'
import {
  createTenantDb,
  deleteTenantDb,
  getTenantDb,
} from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { DEFAULT_LANGUAGE } from '~/app/libs/constants'
import { m } from '~/app/paraglide/messages'

export const createOrganization = async ({
  organizationSlug,
  organizationName,
  creatorUserId,
}: {
  organizationSlug: DB.Organizations['slug']
  organizationName: DB.Organizations['name']
  creatorUserId: string
}) => {
  if (isReservedSlug(organizationSlug)) {
    throw new AppError((o) =>
      m.admin_reserved_slug({ slug: organizationSlug }, o),
    )
  }

  const { organization } = await db.transaction().execute(async (tsx) => {
    const createdOrg = await tsx
      .insertInto('organizations')
      .values({
        id: nanoid(),
        name: organizationName,
        slug: organizationSlug,
      })
      .returningAll()
      .executeTakeFirstOrThrow()

    await tsx
      .insertInto('members')
      .values({
        id: nanoid(),
        organizationId: createdOrg.id,
        userId: creatorUserId,
        role: 'owner',
        createdAt: new Date().toISOString(),
      })
      .execute()

    return { organization: createdOrg }
  })

  const orgId = organization.id as OrganizationId
  try {
    createTenantDb(orgId)
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('organizationSettings')
      .values({
        id: nanoid(),
        language: DEFAULT_LANGUAGE,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .execute()
  } catch (e) {
    await db
      .deleteFrom('organizations')
      .where('id', '=', organization.id)
      .execute()
    await deleteTenantDb(orgId)
    throw e
  }

  return { organization }
}
