import SQLite from 'better-sqlite3'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, test, vi } from 'vitest'
import { closeDb } from '~/app/services/db.server'
import { createOrganization, OrganizationSlugError } from './mutations.server'

const testDir = path.join(tmpdir(), `admin-create-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
const testDbPath = path.join(testDir, 'data.db')
writeFileSync(testDbPath, '')
const raw = new SQLite(testDbPath)
raw.exec(`
  CREATE TABLE organizations (
    id text NOT NULL PRIMARY KEY, name text NOT NULL, slug text NOT NULL,
    logo text NULL, created_at datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    metadata text NULL
  );
  CREATE UNIQUE INDEX organizations_slug_key ON organizations (slug);
  CREATE TABLE members (
    id text NOT NULL PRIMARY KEY, organization_id text NOT NULL,
    user_id text NOT NULL, role text NOT NULL, created_at datetime NOT NULL
  );
  INSERT INTO organizations (id, name, slug) VALUES ('org-1', 'Acme', 'acme');
`)
raw.close()
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

afterAll(async () => {
  await closeDb()
  vi.unstubAllEnvs()
})

const orgCount = () => {
  const db = new SQLite(testDbPath)
  const row = db.prepare('SELECT count(*) AS n FROM organizations').get() as {
    n: number
  }
  db.close()
  return row.n
}

describe('createOrganization', () => {
  test.each([
    ['a slug another organization uses', 'acme'],
    ['a reserved slug', 'admin'],
  ])('%s is an error on the slug field', async (_, slug) => {
    const error = await createOrganization({
      organizationSlug: slug,
      organizationName: 'New',
      creatorUserId: 'user-1',
    }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(OrganizationSlugError)
    expect(orgCount()).toBe(1)
  })
})
