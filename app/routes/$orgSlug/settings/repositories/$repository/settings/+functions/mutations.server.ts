import type { Updateable } from 'kysely'
import { AppError } from '~/app/libs/app-error'
import { clearOrgCache } from '~/app/services/cache.server'
import {
  type ReleaseDetection,
  upsertDefaultReleaseStream,
} from '~/app/services/release-streams.server'
import { getTenantDb, type TenantDB } from '~/app/services/tenant-db.server'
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

export const updateRepository = async (
  organizationId: OrganizationId,
  repositoryId: string,
  data: Pick<Updateable<TenantDB.Repositories>, 'owner' | 'repo'> &
    ReleaseDetection,
) => {
  const { owner, repo, detectionMethod, detectionKey } = data
  await getTenantDb(organizationId)
    .transaction()
    .execute(async (trx) => {
      const result = await trx
        .updateTable('repositories')
        .where('id', '=', repositoryId)
        .set({ owner, repo })
        .executeTakeFirst()
      if (Number(result.numUpdatedRows) !== 1) {
        throw new AppError((o) => m.repos_not_found({}, o))
      }
      await upsertDefaultReleaseStream(trx, repositoryId, {
        detectionMethod,
        detectionKey,
      })
    })
  clearOrgCache(organizationId)
}
