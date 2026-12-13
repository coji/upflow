import { z } from 'zod'

export interface ServiceAccountCredentials {
  clientEmail: string
  privateKey: string
}

const keyFileSchema = z.object({
  client_email: z.email(),
  private_key: z.string().includes('PRIVATE KEY'),
})

/**
 * Google Cloud でダウンロードしたサービスアカウントの鍵 (JSON) から、
 * 共有先のメールアドレスと秘密鍵を取り出す。鍵の JSON でなければ null。
 */
export function parseServiceAccountKey(
  text: string,
): ServiceAccountCredentials | null {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return null
  }
  const parsed = keyFileSchema.safeParse(json)
  if (!parsed.success) return null
  return {
    clientEmail: parsed.data.client_email,
    privateKey: parsed.data.private_key,
  }
}
