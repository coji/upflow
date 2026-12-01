import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

describe('forwarded proto', () => {
  it('server.mjs rewrites req.url with resolveForwardedUrl before Hono sees it', () => {
    const source = readFileSync(path.join(ROOT, 'server.mjs'), 'utf-8')
    expect(source).toMatch(
      /const (\w+) = resolveForwardedUrl\(req\.url, req\.headers\)\s*\n\s*if \(\1\) req\.url = \1\s*\n\s*listener\(req, res\)/,
    )
  })
})
