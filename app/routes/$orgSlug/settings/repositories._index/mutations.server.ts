import { AppError } from '~/app/libs/app-error'
import { clearOrgCache } from '~/app/services/cache.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

export const updateRepositoryTeam = async (
  organizationId: OrganizationId,
  repositoryId: string,
  teamId: string | null,
) => {
  const tenantDb = getTenantDb(organizationId)
  const result = await tenantDb
    .updateTable('repositories')
    .set({ teamId })
    .where('id', '=', repositoryId)
    .executeTakeFirst()

  if (Number(result.numUpdatedRows ?? 0) !== 1) {
    throw new AppError((o) => m.repos_not_found({}, o))
  }
  clearOrgCache(organizationId)
}

export const bulkUpdateRepositoryTeam = async (
  organizationId: OrganizationId,
  repositoryIds: string[],
  teamId: string | null,
) => {
  const uniqueIds = [...new Set(repositoryIds)]
  if (uniqueIds.length === 0) return

  const tenantDb = getTenantDb(organizationId)
  await tenantDb.transaction().execute(async (trx) => {
    const result = await trx
      .updateTable('repositories')
      .set({ teamId })
      .where('id', 'in', uniqueIds)
      .executeTakeFirst()

    if (Number(result.numUpdatedRows ?? 0) !== uniqueIds.length) {
      throw new AppError((o) => m.repos_some_not_found({}, o))
    }
  })
  clearOrgCache(organizationId)
}
