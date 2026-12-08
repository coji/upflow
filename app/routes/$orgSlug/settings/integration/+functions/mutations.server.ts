import type { Insertable } from 'kysely'
import { nanoid } from 'nanoid'
import { db, type DB } from '~/app/services/db.server'
import type { OrganizationId } from '~/app/types/organization'

export const upsertIntegration = async (
  organizationId: OrganizationId,
  data: Omit<
    Insertable<DB.Integrations>,
    'id' | 'organizationId' | 'createdAt' | 'updatedAt'
  >,
) => {
  const existing = await db
    .selectFrom('integrations')
    .select('id')
    .where('organizationId', '=', organizationId)
    .executeTakeFirst()

  if (existing) {
    return await db
      .updateTable('integrations')
      .where('organizationId', '=', organizationId)
      .set(data)
      .execute()
  }
  return await db
    .insertInto('integrations')
    .values({
      id: nanoid(),
      organizationId,
      ...data,
    })
    .execute()
}
