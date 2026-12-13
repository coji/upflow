import { AppError } from '~/app/libs/app-error'
import { clearOrgCache } from '~/app/services/cache.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

export const deleteRepository = async (
  organizationId: OrganizationId,
  repositoryId: string,
) => {
  const tenantDb = getTenantDb(organizationId)
  const result = await tenantDb
    .deleteFrom('repositories')
    .where('id', '=', repositoryId)
    .executeTakeFirst()

  if (Number(result.numDeletedRows ?? 0) !== 1) {
    throw new AppError((o) => m.repos_not_found({}, o))
  }
  clearOrgCache(organizationId)
}
