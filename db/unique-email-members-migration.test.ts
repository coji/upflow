import SQLite from 'better-sqlite3'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const migrationsDir = new URL('./migrations/shared/', import.meta.url)
const migrationName = '20261202133937_unique_email_nocase_and_members.sql'

const migrate = () => {
  const database = new SQLite(':memory:')
  for (const name of readdirSync(migrationsDir).sort()) {
    if (!name.endsWith('.sql') || name >= migrationName) continue
    database.exec(readFileSync(new URL(name, migrationsDir), 'utf8'))
  }
  database.exec(`
    INSERT INTO users (id, name, email, email_verified, role, updated_at)
    VALUES ('u1', 'One', 'One@Example.com', 1, 'user', CURRENT_TIMESTAMP);
    INSERT INTO organizations (id, name, slug) VALUES ('o1', 'Example', 'example');
    INSERT INTO members (id, organization_id, user_id, role, created_at)
    VALUES ('m1', 'o1', 'u1', 'member', CURRENT_TIMESTAMP);
  `)
  database.exec(readFileSync(new URL(migrationName, migrationsDir), 'utf8'))
  return database
}

describe('unique email (case-insensitive) and members migration', () => {
  test('keeps existing rows', () => {
    const database = migrate()
    try {
      expect(database.prepare('SELECT id FROM users').all()).toEqual([
        { id: 'u1' },
      ])
      expect(database.prepare('SELECT id FROM members').all()).toEqual([
        { id: 'm1' },
      ])
    } finally {
      database.close()
    }
  })

  test('rejects an email that differs only by case', () => {
    const database = migrate()
    try {
      expect(() =>
        database.exec(`
          INSERT INTO users (id, name, email, email_verified, role, updated_at)
          VALUES ('u2', 'Two', 'one@example.COM', 1, 'user', CURRENT_TIMESTAMP)
        `),
      ).toThrow(/UNIQUE/)
    } finally {
      database.close()
    }
  })

  test('rejects a second membership of the same user in the same org', () => {
    const database = migrate()
    try {
      expect(() =>
        database.exec(`
          INSERT INTO members (id, organization_id, user_id, role, created_at)
          VALUES ('m2', 'o1', 'u1', 'member', CURRENT_TIMESTAMP)
        `),
      ).toThrow(/UNIQUE/)
      database.exec(`
        INSERT INTO members (id, organization_id, user_id, role, created_at)
        VALUES ('m2', 'o1', 'u1', 'member', CURRENT_TIMESTAMP)
        ON CONFLICT (organization_id, user_id) DO NOTHING
      `)
      expect(
        database.prepare('SELECT count(*) AS n FROM members').get(),
      ).toEqual({ n: 1 })
    } finally {
      database.close()
    }
  })
})
