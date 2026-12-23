import type { IncomingMessage } from 'node:http'
import { describe, expect, test, vi } from 'vitest'
import { createOriginGuard } from './origin-guard.mjs'

const SECRET = 'test-origin-secret'

const requestWith = (headers: Record<string, string>, url = '/org?tab=1') =>
  ({
    method: 'GET',
    url,
    headers: Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
    ),
    rawHeaders: Object.entries(headers).flat(),
  }) as unknown as IncomingMessage

const rawNames = (req: IncomingMessage) =>
  req.rawHeaders.filter((_, i) => i % 2 === 0).map((n) => n.toLowerCase())

describe('createOriginGuard', () => {
  test('lets everything through without logging when no secret is set', () => {
    const warn = vi.fn()
    const guard = createOriginGuard({ secret: undefined, enforce: false, warn })
    expect(guard(requestWith({ Host: 'app.fly.dev' }))).toBe(true)
    expect(warn).not.toHaveBeenCalled()
  })

  test('refuses to start when enforcement has no secret', () => {
    expect(() =>
      createOriginGuard({ secret: undefined, enforce: true }),
    ).toThrow(/ORIGIN_SECRET/)
  })

  test('only logs a direct request until enforcement is on', () => {
    const warn = vi.fn()
    const guard = createOriginGuard({ secret: SECRET, enforce: false, warn })
    expect(guard(requestWith({ Host: 'app.fly.dev' }))).toBe(true)
    expect(warn).toHaveBeenCalledWith(
      '[origin-guard] would reject GET /org host=app.fly.dev',
    )
  })

  test.each([
    ['missing', {}],
    ['wrong', { 'X-Origin-Secret': 'nope' }],
    ['empty', { 'X-Origin-Secret': '' }],
  ])('rejects a request with a %s secret', (_label, headers) => {
    const guard = createOriginGuard({
      secret: SECRET,
      enforce: true,
      warn: vi.fn(),
    })
    // A forged Host must not help.
    expect(guard(requestWith({ Host: 'upflow.team', ...headers }))).toBe(false)
  })

  test('accepts the right secret and removes it from the request', () => {
    const guard = createOriginGuard({ secret: SECRET, enforce: true })
    const req = requestWith({ Host: 'upflow.team', 'X-Origin-Secret': SECRET })
    expect(guard(req)).toBe(true)
    expect(req.headers['x-origin-secret']).toBeUndefined()
    expect(rawNames(req)).toEqual(['host'])
  })

  test('always lets the health check through', () => {
    const guard = createOriginGuard({ secret: SECRET, enforce: true })
    expect(guard(requestWith({}, '/healthcheck'))).toBe(true)
  })

  test.each([
    ['Cloudflare', { 'X-Origin-Secret': SECRET }, '203.0.113.5'],
    ['a direct client forging CF-Connecting-IP', {}, '198.51.100.7'],
  ])('resolves the client address for %s', (_label, headers, expected) => {
    const guard = createOriginGuard({
      secret: SECRET,
      enforce: false,
      warn: vi.fn(),
    })
    const req = requestWith({
      'CF-Connecting-IP': '203.0.113.5',
      'Fly-Client-IP': '198.51.100.7',
      'X-Upflow-Client-IP': '192.0.2.1',
      ...headers,
    })
    guard(req)
    expect(req.headers['x-upflow-client-ip']).toBe(expected)
    const i = req.rawHeaders.indexOf('x-upflow-client-ip')
    expect(req.rawHeaders[i + 1]).toBe(expected)
    expect(
      rawNames(req).filter((n) => n === 'x-upflow-client-ip'),
    ).toHaveLength(1)
  })
})
