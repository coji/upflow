import SQLite from 'better-sqlite3'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const migrationsDir = new URL('./migrations/tenant/', import.meta.url)
const migrationName = '20261209124206_add_release_streams.sql'

const migrate = () => {
  const database = new SQLite(':memory:')
  for (const name of readdirSync(migrationsDir).sort()) {
    if (!name.endsWith('.sql') || name >= migrationName) continue
    database.exec(readFileSync(new URL(name, migrationsDir), 'utf8'))
  }
  database.exec(`
    INSERT INTO repositories (id, integration_id, provider, owner, repo, release_detection_method, release_detection_key, updated_at)
    VALUES
      ('r1', 'i1', 'github', 'acme', 'web', 'branch', 'production', CURRENT_TIMESTAMP),
      ('r2', 'i1', 'github', 'acme', 'mono', 'tags', '^api/', CURRENT_TIMESTAMP);
    INSERT INTO pull_requests (repo, number, source_branch, target_branch, state, author, title, url, pull_request_created_at, repository_id, released_at)
    VALUES ('web', 1, 'feat', 'main', 'merged', 'alice', 'Add', 'https://example.com/1', '2026-12-01T00:00:00Z', 'r1', '2026-12-02T00:00:00Z');
    INSERT INTO github_raw_data (repository_id, pull_request_number, pull_request, commits, reviews, discussions)
    VALUES ('r2', 1, '{}', '[]', '[]', '[]');
  `)
  database.exec(readFileSync(new URL(migrationName, migrationsDir), 'utf8'))
  return database
}

describe('add release_streams migration', () => {
  test('moves each repository detection setting into a default stream', () => {
    const database = migrate()
    try {
      expect(
        database
          .prepare(
            `SELECT repository_id, name, detection_method, detection_key, path_filter, display_order
             FROM release_streams ORDER BY repository_id`,
          )
          .all(),
      ).toEqual([
        {
          repository_id: 'r1',
          name: 'default',
          detection_method: 'branch',
          detection_key: 'production',
          path_filter: null,
          display_order: 0,
        },
        {
          repository_id: 'r2',
          name: 'default',
          detection_method: 'tags',
          detection_key: '^api/',
          path_filter: null,
          display_order: 0,
        },
      ])
    } finally {
      database.close()
    }
  })

  test('drops the detection columns from repositories and keeps child rows', () => {
    const database = migrate()
    try {
      const columns = (
        database.prepare(`PRAGMA table_info(repositories)`).all() as {
          name: string
        }[]
      ).map((c) => c.name)
      expect(columns).not.toContain('release_detection_method')
      expect(columns).not.toContain('release_detection_key')
      expect(
        database
          .prepare(`SELECT repository_id, released_at FROM pull_requests`)
          .all(),
      ).toEqual([{ repository_id: 'r1', released_at: '2026-12-02T00:00:00Z' }])
      expect(
        database.prepare(`SELECT count(*) AS n FROM github_raw_data`).get(),
      ).toEqual({ n: 1 })
      expect(database.prepare(`PRAGMA foreign_key_check`).all()).toEqual([])
    } finally {
      database.close()
    }
  })

  test('rejects a second stream with the same name and deletes streams with the repository', () => {
    const database = migrate()
    try {
      expect(() =>
        database.exec(`
          INSERT INTO release_streams (id, repository_id, name, detection_method, detection_key)
          VALUES ('s-dup', 'r1', 'default', 'branch', 'main')
        `),
      ).toThrow(/UNIQUE/)
      database.exec(
        `PRAGMA foreign_keys = on; DELETE FROM repositories WHERE id = 'r1'`,
      )
      expect(
        database.prepare(`SELECT repository_id FROM release_streams`).all(),
      ).toEqual([{ repository_id: 'r2' }])
    } finally {
      database.close()
    }
  })
})
