import { getDefaultReleaseStream } from '~/app/services/release-streams.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export const getRepository = async (
  organizationId: OrganizationId,
  repositoryId: string,
) => {
  const tenantDb = getTenantDb(organizationId)
  return await tenantDb
    .selectFrom('repositories')
    .where('id', '=', repositoryId)
    .selectAll()
    .executeTakeFirst()
}

export const getRepositoryWithReleaseDetection = async (
  organizationId: OrganizationId,
  repositoryId: string,
) => {
  const tenantDb = getTenantDb(organizationId)
  const repository = await getRepository(organizationId, repositoryId)
  if (!repository) return null
  const stream = await getDefaultReleaseStream(tenantDb, repositoryId)
  return {
    ...repository,
    detectionMethod: stream?.detectionMethod ?? null,
    detectionKey: stream?.detectionKey ?? null,
  }
}
