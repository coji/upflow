import { db, sql, type DB, type Updateable } from '~/app/services/db.server'
import { getTenantDb, type TenantDB } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export const updateOrganization = async (
  id: string,
  data: Omit<Updateable<DB.Organizations>, 'createdAt'>,
) => {
  return await db
    .updateTable('organizations')
    .where('id', '=', id)
    .set({ ...data })
    .execute()
}

export const updateOrganizationSetting = async (
  organizationId: OrganizationId,
  data: Pick<
    Updateable<TenantDB.OrganizationSettings>,
    | 'releaseDetectionMethod'
    | 'releaseDetectionKey'
    | 'isActive'
    | 'timezone'
    | 'language'
    | 'durationBasis'
  >,
) => {
  const tenantDb = getTenantDb(organizationId)
  return await tenantDb
    .updateTable('organizationSettings')
    .set({ ...data, updatedAt: sql`CURRENT_TIMESTAMP` })
    .execute()
}
