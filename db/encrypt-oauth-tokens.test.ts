import { decryptOAuthToken } from 'better-auth/oauth2'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { decryptOauthToken } from '~/app/services/oauth-token.server'
import { encryptStoredOauthTokens } from './encrypt-oauth-tokens'

const SECRET = 'test-secret-test-secret-test-secret'

beforeEach(() => vi.stubEnv('BETTER_AUTH_SECRET', SECRET))
afterEach(() => vi.unstubAllEnvs())

const setup = () => {
  const db = new Database(':memory:')
  db.exec(
    'CREATE TABLE accounts (id TEXT PRIMARY KEY, provider_id TEXT, access_token TEXT, refresh_token TEXT)',
  )
  const insert = db.prepare('INSERT INTO accounts VALUES (?, ?, ?, ?)')
  insert.run('a', 'github', 'ghu_access', 'ghr_refresh')
  insert.run('b', 'github', null, null)
  const read = () =>
    db.prepare('SELECT * FROM accounts ORDER BY id').all() as {
      access_token: string
      refresh_token: string
    }[]
  return { db, read }
}

describe('encryptStoredOauthTokens', () => {
  test('encrypts plaintext tokens once and leaves empty ones alone', async () => {
    const { db, read } = setup()
    expect(await encryptStoredOauthTokens(db)).toBe(1)
    const [a, b] = read()
    expect(a.access_token).not.toContain('ghu_')
    expect(await decryptOauthToken(a.access_token)).toBe('ghu_access')
    expect(await decryptOauthToken(a.refresh_token)).toBe('ghr_refresh')
    expect(b.access_token).toBeNull()

    expect(await encryptStoredOauthTokens(db)).toBe(0)
    expect(read()[0]).toEqual(a)
  })

  test('writes the format Better Auth reads', async () => {
    const { db, read } = setup()
    await encryptStoredOauthTokens(db)
    const ctx = {
      options: { account: { encryptOAuthTokens: true } },
      secretConfig: SECRET,
    } as unknown as Parameters<typeof decryptOAuthToken>[1]
    expect(await decryptOAuthToken(read()[0].access_token, ctx)).toBe(
      'ghu_access',
    )
  })

  test('passes a token stored before encryption through', async () => {
    expect(await decryptOauthToken('ghu_old')).toBe('ghu_old')
  })
})
