import { nanoid } from 'nanoid'
import { AppError } from '~/app/libs/app-error'
import { sql } from '~/app/services/db.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'
import type { ServiceAccountCredentials } from './service-account-key'

/**
 * The key is write-only: `credentials: null` keeps the saved key and its
 * service account email. Returns false when nothing would change.
 */
export const upsertExportSetting = async (
  organizationId: OrganizationId,
  data: { sheetId: string; credentials: ServiceAccountCredentials | null },
): Promise<boolean> => {
  const tenantDb = getTenantDb(organizationId)
  const existing = await tenantDb
    .selectFrom('exportSettings')
    .select(['id', 'sheetId', 'clientEmail', 'privateKey'])
    .executeTakeFirst()

  const credentials =
    data.credentials ??
    (existing?.privateKey
      ? { clientEmail: existing.clientEmail, privateKey: existing.privateKey }
      : null)
  if (!credentials) {
    throw new AppError((o) => m.export_key_required({}, o), {
      field: 'serviceAccountKey',
    })
  }

  if (existing) {
    if (
      existing.sheetId === data.sheetId &&
      existing.clientEmail === credentials.clientEmail &&
      existing.privateKey === credentials.privateKey
    ) {
      return false
    }
    await tenantDb
      .updateTable('exportSettings')
      .where('id', '=', existing.id)
      .set({
        sheetId: data.sheetId,
        ...credentials,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .execute()
    return true
  }
  await tenantDb
    .insertInto('exportSettings')
    .values({
      id: nanoid(),
      sheetId: data.sheetId,
      ...credentials,
      updatedAt: sql`CURRENT_TIMESTAMP`,
    })
    .execute()
  return true
}
