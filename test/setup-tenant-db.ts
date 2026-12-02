import SQLite from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const tenantSchema = readFileSync(
  path.resolve(import.meta.dirname, '../db/tenant.sql'),
  'utf-8',
)

export function setupTenantSchema(dbPath: string): void {
  const db = new SQLite(dbPath)
  try {
    db.exec(tenantSchema)
  } finally {
    db.close()
  }
}
