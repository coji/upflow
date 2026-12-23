import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto'

/**
 * GitHub tokens start with a `gho_` / `ghu_` / `ghr_` style prefix. Better
 * Auth's ciphertext is hex (or `$ba$...`), so it never matches.
 */
export const isPlaintextGithubToken = (value: string): boolean =>
  /^gh[a-z]_/.test(value)

const encryptionKey = () => {
  const key = process.env.BETTER_AUTH_SECRET
  if (!key) throw new Error('BETTER_AUTH_SECRET is not set')
  return key
}

/** Same format Better Auth writes with `account.encryptOAuthTokens`. */
export const encryptOauthToken = async (token: string): Promise<string> =>
  await symmetricEncrypt({ key: encryptionKey(), data: token })

/** Rows written before encryption was turned on are returned as they are. */
export const decryptOauthToken = async (stored: string): Promise<string> =>
  isPlaintextGithubToken(stored)
    ? stored
    : await symmetricDecrypt({ key: encryptionKey(), data: stored })
