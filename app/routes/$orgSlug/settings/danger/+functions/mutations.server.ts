import { db } from '~/app/services/db.server'
import { deleteTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export const deleteOrganization = async (id: OrganizationId) => {
  await deleteTenantDb(id)
  await db.deleteFrom('organizations').where('id', '=', id).execute()
}
