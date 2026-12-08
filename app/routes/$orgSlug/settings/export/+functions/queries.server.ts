import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export const getExportSettingForDisplay = async (
  organizationId: OrganizationId,
) => {
  const tenantDb = getTenantDb(organizationId)
  const setting = await tenantDb
    .selectFrom('exportSettings')
    .select(['sheetId', 'clientEmail', 'privateKey'])
    .executeTakeFirst()
  if (!setting) return undefined
  return {
    sheetId: setting.sheetId,
    clientEmail: setting.clientEmail,
    hasPrivateKey: !!setting.privateKey,
  }
}
