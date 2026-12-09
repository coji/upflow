import SQLite from 'better-sqlite3'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, test, vi } from 'vitest'
import { closeAllTenantDbs } from '~/app/services/tenant-db.server'
import { toOrgId } from '~/app/types/organization'
import { DEFAULT_LANGUAGE, DEFAULT_TIMEZONE } from '~/app/libs/constants'
import { getOrganizationDisplaySettings } from './display-settings.server'

const testDir = path.join(tmpdir(), `display-settings-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
const testDbPath = path.join(testDir, 'data.db')
writeFileSync(testDbPath, '')

vi.stubEnv('UPFLOW_DATA_DIR', path.dirname(testDbPath))

function createTenantWithSettings(
  orgId: string,
  timezone?: string,
  language = 'en',
) {
  const dbPath = path.join(testDir, `tenant_${orgId}.db`)
  const db = new SQLite(dbPath)
  db.exec(`
    CREATE TABLE IF NOT EXISTS organization_settings (
      id TEXT PRIMARY KEY,
      timezone TEXT NOT NULL DEFAULT 'Asia/Tokyo',
      language TEXT NOT NULL DEFAULT 'en',
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
    )
  `)
  if (timezone !== undefined) {
    db.exec(
      `INSERT INTO organization_settings (id, timezone, language, updated_at) VALUES ('s1', '${timezone}', '${language}', datetime('now'))`,
    )
  }
  db.close()
}

function createTenantEmpty(orgId: string) {
  const dbPath = path.join(testDir, `tenant_${orgId}.db`)
  const db = new SQLite(dbPath)
  db.exec(`
    CREATE TABLE IF NOT EXISTS organization_settings (
      id TEXT PRIMARY KEY,
      timezone TEXT NOT NULL DEFAULT 'Asia/Tokyo',
      language TEXT NOT NULL DEFAULT 'en',
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
    )
  `)
  db.close()
}

afterAll(async () => {
  await closeAllTenantDbs()
})

describe('getOrganizationDisplaySettings', () => {
  test('returns configured timezone and locale', async () => {
    const orgId = toOrgId(`ds-configured-${Date.now()}`)
    createTenantWithSettings(orgId, 'America/New_York', 'ja')
    expect(await getOrganizationDisplaySettings(orgId)).toEqual({
      timezone: 'America/New_York',
      locale: 'ja',
    })
  })

  test('returns defaults when no settings row exists', async () => {
    const orgId = toOrgId(`ds-no-row-${Date.now()}`)
    createTenantEmpty(orgId)
    expect(await getOrganizationDisplaySettings(orgId)).toEqual({
      timezone: DEFAULT_TIMEZONE,
      locale: DEFAULT_LANGUAGE,
    })
  })

  test('falls back to the base locale for an unsupported language', async () => {
    const orgId = toOrgId(`ds-unsupported-${Date.now()}`)
    createTenantWithSettings(orgId, 'Asia/Tokyo', 'fr')
    expect(await getOrganizationDisplaySettings(orgId)).toEqual({
      timezone: 'Asia/Tokyo',
      locale: 'en',
    })
  })
})
