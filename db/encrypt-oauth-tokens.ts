import Database from 'better-sqlite3'
import { consola } from 'consola'
import 'dotenv/config'
import { join } from 'node:path'
import {
  encryptOauthToken,
  isPlaintextGithubToken,
} from '~/app/services/oauth-token.server'
import { resolveDataDir } from './data-dir'

interface AccountTokens {
  id: string
  access_token: string | null
  refresh_token: string | null
}

const encryptIfPlaintext = async (token: string | null) =>
  token && isPlaintextGithubToken(token)
    ? await encryptOauthToken(token)
    : token

/** Encrypts GitHub tokens still stored in plaintext. Returns the row count. */
export async function encryptStoredOauthTokens(
  db: InstanceType<typeof Database>,
): Promise<number> {
  const rows = db
    .prepare(
      "SELECT id, access_token, refresh_token FROM accounts WHERE provider_id = 'github'",
    )
    .all() as AccountTokens[]
  const update = db.prepare(
    'UPDATE accounts SET access_token = ?, refresh_token = ? WHERE id = ?',
  )

  let encrypted = 0
  for (const row of rows) {
    const accessToken = await encryptIfPlaintext(row.access_token)
    const refreshToken = await encryptIfPlaintext(row.refresh_token)
    if (
      accessToken === row.access_token &&
      refreshToken === row.refresh_token
    ) {
      continue
    }
    update.run(accessToken, refreshToken, row.id)
    encrypted++
  }
  return encrypted
}

if (process.argv[1]?.includes('encrypt-oauth-tokens')) {
  const db = new Database(join(resolveDataDir(), 'data.db'))
  try {
    const encrypted = await encryptStoredOauthTokens(db)
    consola.info(`Encrypted OAuth tokens of ${encrypted} account(s).`)
  } finally {
    db.close()
  }
}
