import { db } from '~/app/services/db.server'
import type { OrganizationId } from '~/app/types/organization'

export const getOrganization = async (organizationId: OrganizationId) => {
  return await db
    .selectFrom('organizations')
    .selectAll()
    .where('id', '=', organizationId)
    .executeTakeFirst()
}
