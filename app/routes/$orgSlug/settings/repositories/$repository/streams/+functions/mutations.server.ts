import { nanoid } from 'nanoid'
import { AppError } from '~/app/libs/app-error'
import { isUniqueViolation } from '~/app/libs/db-utils'
import { clearOrgCache } from '~/app/services/cache.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

export interface ReleaseStreamInput {
  name: string
  detectionMethod: 'branch' | 'tags'
  detectionKey: string
  pathFilter: string | null
  displayOrder: number
}

export const createReleaseStream = async (
  organizationId: OrganizationId,
  repositoryId: string,
  input: ReleaseStreamInput,
) => {
  try {
    await getTenantDb(organizationId)
      .insertInto('releaseStreams')
      .values({ id: nanoid(), repositoryId, ...input })
      .execute()
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new AppError(
        (o) => m.streams_error_duplicate_name({ name: input.name }, o),
        { field: 'name' },
      )
    }
    throw e
  }
  clearOrgCache(organizationId)
}

export const updateReleaseStream = async (
  organizationId: OrganizationId,
  repositoryId: string,
  id: string,
  input: ReleaseStreamInput,
) => {
  let result
  try {
    result = await getTenantDb(organizationId)
      .updateTable('releaseStreams')
      .set({
        ...input,
        updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      })
      .where('id', '=', id)
      .where('repositoryId', '=', repositoryId)
      .executeTakeFirst()
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new AppError(
        (o) => m.streams_error_duplicate_name({ name: input.name }, o),
        { field: 'name' },
      )
    }
    throw e
  }
  if (Number(result.numUpdatedRows) !== 1) {
    throw new AppError((o) => m.streams_error_not_found({}, o))
  }
  clearOrgCache(organizationId)
}

export const deleteReleaseStream = async (
  organizationId: OrganizationId,
  repositoryId: string,
  id: string,
) => {
  const result = await getTenantDb(organizationId)
    .deleteFrom('releaseStreams')
    .where('id', '=', id)
    .where('repositoryId', '=', repositoryId)
    .executeTakeFirst()
  if (Number(result.numDeletedRows) !== 1) {
    throw new AppError((o) => m.streams_error_not_found({}, o))
  }
  clearOrgCache(organizationId)
}
