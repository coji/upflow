import { describe, expect, test } from 'vitest'
import { parseServiceAccountKey } from './service-account-key'

const privateKey =
  '-----BEGIN PRIVATE KEY-----\nMIIEv\n-----END PRIVATE KEY-----\n'
const keyFile = JSON.stringify(
  {
    type: 'service_account',
    project_id: 'example',
    private_key: privateKey,
    client_email: 'export@example.iam.gserviceaccount.com',
  },
  null,
  2,
)

describe('parseServiceAccountKey', () => {
  test('reads the share address and the private key from the key file', () => {
    expect(parseServiceAccountKey(keyFile)).toEqual({
      clientEmail: 'export@example.iam.gserviceaccount.com',
      privateKey,
    })
  })

  test('still reads a key pasted into a one-line field (line breaks dropped)', () => {
    expect(parseServiceAccountKey(keyFile.replaceAll('\n', ''))).toEqual({
      clientEmail: 'export@example.iam.gserviceaccount.com',
      privateKey,
    })
  })

  test.each([
    ['a bare PEM key', privateKey],
    ['JSON without an email', JSON.stringify({ private_key: privateKey })],
    [
      'JSON without a private key',
      JSON.stringify({ client_email: 'a@example.com', private_key: 'x' }),
    ],
    ['empty text', ''],
  ])('%s is not a key file', (_, text) => {
    expect(parseServiceAccountKey(text)).toBeNull()
  })
})
