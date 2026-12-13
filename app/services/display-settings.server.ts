import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { DEFAULT_LANGUAGE, DEFAULT_TIMEZONE } from '~/app/libs/constants'
import { toLocale, type Locale } from '~/app/libs/locale'
import { toDurationBasis, type DurationBasis } from '~/app/libs/duration-basis'

export interface OrganizationDisplaySettings {
  timezone: string
  locale: Locale
  durationBasis: DurationBasis
}

export async function getOrganizationDisplaySettings(
  organizationId: OrganizationId,
): Promise<OrganizationDisplaySettings> {
  const tenantDb = getTenantDb(organizationId)
  const row = await tenantDb
    .selectFrom('organizationSettings')
    .select(['timezone', 'language', 'durationBasis'])
    .executeTakeFirst()
  return {
    timezone: row?.timezone ?? DEFAULT_TIMEZONE,
    locale: toLocale(row?.language ?? DEFAULT_LANGUAGE),
    durationBasis: toDurationBasis(row?.durationBasis),
  }
}
