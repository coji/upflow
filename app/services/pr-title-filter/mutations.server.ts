import { nanoid } from 'nanoid'
import { AppError } from '~/app/libs/app-error'
import { isUniqueViolation } from '~/app/libs/db-utils'
import {
  normalizePattern,
  type PrFilterTarget,
} from '~/app/libs/pr-title-filter'
import { clearOrgCache } from '~/app/services/cache.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

const rethrowDuplicateAsAppError = (error: unknown): never => {
  if (isUniqueViolation(error)) {
    throw new AppError((o) => m.pr_filters_duplicate({}, o), {
      field: 'pattern',
    })
  }
  throw error
}

export const createPrTitleFilter = async (
  organizationId: OrganizationId,
  input: {
    target?: PrFilterTarget
    pattern: string
    isEnabled?: boolean
    userId: string
  },
): Promise<{ id: string }> => {
  const tenantDb = getTenantDb(organizationId)
  const id = nanoid()
  const now = new Date().toISOString()
  const normalized = normalizePattern(input.pattern)
  await tenantDb
    .insertInto('prTitleFilters')
    .values({
      id,
      target: input.target ?? 'title',
      pattern: input.pattern.trim(),
      normalizedPattern: normalized,
      isEnabled: input.isEnabled === false ? 0 : 1,
      createdBy: input.userId,
      updatedBy: input.userId,
      createdAt: now,
      updatedAt: now,
    })
    .execute()
    .catch(rethrowDuplicateAsAppError)
  clearOrgCache(organizationId)
  return { id }
}

export const updatePrTitleFilter = async (
  organizationId: OrganizationId,
  id: string,
  input: { pattern?: string; isEnabled?: boolean; userId: string },
): Promise<void> => {
  const tenantDb = getTenantDb(organizationId)
  const now = new Date().toISOString()
  const values: Record<string, string | number> = {
    updatedBy: input.userId,
    updatedAt: now,
  }
  if (input.pattern !== undefined) {
    values.pattern = input.pattern.trim()
    values.normalizedPattern = normalizePattern(input.pattern)
  }
  if (input.isEnabled !== undefined) {
    values.isEnabled = input.isEnabled ? 1 : 0
  }
  await tenantDb
    .updateTable('prTitleFilters')
    .set(values)
    .where('id', '=', id)
    .execute()
    .catch(rethrowDuplicateAsAppError)
  clearOrgCache(organizationId)
}

export interface DeletedPrTitleFilter {
  target: PrFilterTarget
  pattern: string
  isEnabled: boolean
}

/** Returns what was deleted, so the caller can offer to put it back */
export const deletePrTitleFilter = async (
  organizationId: OrganizationId,
  id: string,
): Promise<DeletedPrTitleFilter | null> => {
  const tenantDb = getTenantDb(organizationId)
  const deleted = await tenantDb
    .deleteFrom('prTitleFilters')
    .where('id', '=', id)
    .returning(['target', 'pattern', 'isEnabled'])
    .executeTakeFirst()
  clearOrgCache(organizationId)
  if (!deleted) return null
  return {
    target: deleted.target as PrFilterTarget,
    pattern: deleted.pattern,
    isEnabled: deleted.isEnabled === 1,
  }
}
