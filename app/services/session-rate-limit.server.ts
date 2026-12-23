import { createRateLimiter } from '~/app/libs/rate-limiter'
import { m } from '~/app/paraglide/messages'
import type { OrgContext } from '~/app/services/auth.server'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

/**
 * Limits how much one session can read, so a stolen session cookie cannot
 * copy an organization's data quickly. Counting by session instead of IP keeps
 * the limit effective when the attacker rotates addresses. The numbers are far
 * above what a person clicking through the dashboards produces.
 */
const requestLimiter = createRateLimiter([
  { windowMs: MINUTE_MS, max: 300 },
  { windowMs: HOUR_MS, max: 3_000 },
])

/** One export contains every PR of the organization, so a few are enough. */
const exportLimiter = createRateLimiter([{ windowMs: HOUR_MS, max: 10 }])

type SessionActor = Pick<OrgContext, 'sessionId'> & {
  user: Pick<OrgContext['user'], 'id'>
  organization: Pick<OrgContext['organization'], 'id'>
}

const enforce = (
  name: string,
  limiter: ReturnType<typeof createRateLimiter>,
  { sessionId, user, organization }: SessionActor,
): void => {
  const result = limiter.consume(sessionId)
  if (result.allowed) return
  console.warn(`[rate-limit] ${name} exceeded`, {
    userId: user.id,
    organizationId: organization.id,
  })
  throw new Response(m.error_too_many_requests(), {
    status: 429,
    statusText: 'Too Many Requests',
    headers: { 'Retry-After': String(result.retryAfterSeconds) },
  })
}

export const enforceSessionRequestLimit = (actor: SessionActor): void =>
  enforce('requests', requestLimiter, actor)

export const enforceSessionExportLimit = (actor: SessionActor): void =>
  enforce('export', exportLimiter, actor)
