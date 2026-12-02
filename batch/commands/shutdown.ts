import { closeDb } from '~/app/services/db.server'
import { closeAllTenantDbs } from '~/app/services/tenant-db.server'

export async function shutdown(): Promise<void> {
  await closeAllTenantDbs()
  await closeDb()
}
