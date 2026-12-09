import type { Insertable } from 'kysely'
import { nanoid } from 'nanoid'
import { AppError } from '~/app/libs/app-error'
import { sql } from '~/app/services/db.server'
import { getTenantDb, type TenantDB } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

/**
 * The private key is write-only: an empty `privateKey` keeps the stored key.
 */
export const upsertExportSetting = async (
  organizationId: OrganizationId,
  data: Omit<Insertable<TenantDB.ExportSettings>, 'id' | 'updatedAt'>,
) => {
  const tenantDb = getTenantDb(organizationId)
  const existing = await tenantDb
    .selectFrom('exportSettings')
    .select(['id', 'privateKey'])
    .executeTakeFirst()

  const privateKey = data.privateKey || existing?.privateKey
  if (!privateKey) {
    throw new AppError((o) => m.export_private_key_required({}, o))
  }

  if (existing) {
    return await tenantDb
      .updateTable('exportSettings')
      .where('id', '=', existing.id)
      .set({ ...data, privateKey, updatedAt: sql`CURRENT_TIMESTAMP` })
      .execute()
  }
  return await tenantDb
    .insertInto('exportSettings')
    .values({
      id: nanoid(),
      ...data,
      privateKey,
      updatedAt: sql`CURRENT_TIMESTAMP`,
    })
    .execute()
}
