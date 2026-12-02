import {
  PR_FILTER_TARGETS,
  type PrFilterPattern,
  type PrFilterTarget,
} from '~/app/libs/pr-title-filter'
import {
  getTenantDb,
  getTenantDbWithoutJsonParsing,
} from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export type PrTitleFilterRow = {
  id: string
  target: PrFilterTarget
  pattern: string
  normalizedPattern: string
  isEnabled: boolean
  createdBy: string
  updatedBy: string
  createdAt: string
  updatedAt: string
}

export const listPrTitleFilters = async (
  organizationId: OrganizationId,
): Promise<PrTitleFilterRow[]> => {
  const tenantDb = getTenantDbWithoutJsonParsing(organizationId)
  const rows = await tenantDb
    .selectFrom('prTitleFilters')
    .select([
      'id',
      'target',
      'pattern',
      'normalizedPattern',
      'isEnabled',
      'createdBy',
      'updatedBy',
      'createdAt',
      'updatedAt',
    ])
    .orderBy('createdAt', 'asc')
    .execute()
  return rows.map((row) => ({
    ...row,
    target: toPrFilterTarget(row.target),
    isEnabled: Boolean(row.isEnabled),
  }))
}

export const listEnabledPrTitleFilterPatterns = async (
  organizationId: OrganizationId,
): Promise<PrFilterPattern[]> => {
  const tenantDb = getTenantDbWithoutJsonParsing(organizationId)
  const rows = await tenantDb
    .selectFrom('prTitleFilters')
    .select(['target', 'normalizedPattern'])
    .where('isEnabled', '=', 1)
    .execute()
  return rows.map((row) => ({
    target: toPrFilterTarget(row.target),
    pattern: row.normalizedPattern,
  }))
}

const toPrFilterTarget = (value: string): PrFilterTarget => {
  const target = PR_FILTER_TARGETS.find((t) => t === value)
  if (!target) throw new Error(`Unknown PR filter target: ${value}`)
  return target
}

export const RECENT_PR_TITLES_LIMIT = 1000
export const listRecentPullRequestTitles = async (
  organizationId: OrganizationId,
  sinceDays = 90,
): Promise<{ repositoryId: string; number: number; title: string }[]> => {
  const tenantDb = getTenantDbWithoutJsonParsing(organizationId)
  const cutoff = new Date(
    Date.now() - sinceDays * 24 * 60 * 60 * 1000,
  ).toISOString()
  return await tenantDb
    .selectFrom('pullRequests')
    .select(['repositoryId', 'number', 'title'])
    .where('pullRequestCreatedAt', '>=', cutoff)
    .orderBy('pullRequestCreatedAt', 'desc')
    .limit(RECENT_PR_TITLES_LIMIT)
    .execute()
}
