import { describe, expect, test, vi } from 'vitest'
import type { OrganizationId } from '~/app/types/organization'
import {
  enforceSessionExportLimit,
  enforceSessionRequestLimit,
} from './session-rate-limit.server'

vi.spyOn(console, 'warn').mockImplementation(() => {})

const actor = (sessionId: string) => ({
  sessionId,
  user: { id: 'u1' },
  organization: { id: 'o1' as OrganizationId },
})

const catchResponse = (fn: () => void): Response => {
  try {
    fn()
  } catch (e) {
    if (e instanceof Response) return e
    throw e
  }
  throw new Error('expected a Response to be thrown')
}

describe('session rate limits', () => {
  test('answers 429 with Retry-After once one session makes too many requests', () => {
    for (let i = 0; i < 300; i++) enforceSessionRequestLimit(actor('s1'))
    const res = catchResponse(() => enforceSessionRequestLimit(actor('s1')))
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0)
    // The same user's other session keeps working.
    expect(() => enforceSessionRequestLimit(actor('s2'))).not.toThrow()
  })

  test('allows ten exports an hour', () => {
    for (let i = 0; i < 10; i++) enforceSessionExportLimit(actor('s3'))
    expect(
      catchResponse(() => enforceSessionExportLimit(actor('s3'))).status,
    ).toBe(429)
  })
})
