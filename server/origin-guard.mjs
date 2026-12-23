import { createHash, timingSafeEqual } from 'node:crypto'

/** Added by a Cloudflare Transform Rule; proves the request came through Cloudflare. */
export const ORIGIN_SECRET_HEADER = 'x-origin-secret'
/** The client address this server vouches for. Read by Better Auth rate limiting. */
export const CLIENT_IP_HEADER = 'x-upflow-client-ip'

/** Fly's health check connects to the machine directly, without Cloudflare. */
const EXEMPT_PATHS = new Set(['/healthcheck'])

/** @param {string} value */
const sha256 = (value) => createHash('sha256').update(value).digest()

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {string} name lower-case header name
 */
const removeHeader = (req, name) => {
  delete req.headers[name]
  // @hono/node-server builds the Request from rawHeaders, not headers.
  for (let i = req.rawHeaders.length - 2; i >= 0; i -= 2) {
    if (req.rawHeaders[i].toLowerCase() === name) req.rawHeaders.splice(i, 2)
  }
}

/**
 * Accepts only requests forwarded by Cloudflare, identified by a shared secret
 * (the Host header can be forged, so it proves nothing).
 *
 * Roll out in this order: set `secret` (requests without it are only logged),
 * add the header in Cloudflare, check the log, then set `enforce`. Enforcing
 * before Cloudflare sends the header would reject every request.
 *
 * @param {object} options
 * @param {string | undefined} options.secret unset disables the guard
 * @param {boolean} options.enforce reject instead of only logging
 * @param {(message: string) => void} [options.warn]
 * @returns {(req: import('node:http').IncomingMessage) => boolean} false when
 *   the request must be rejected
 */
export function createOriginGuard({ secret, enforce, warn = console.warn }) {
  if (enforce && !secret) {
    throw new Error('ORIGIN_SECRET_ENFORCE=1 requires ORIGIN_SECRET')
  }
  const expected = secret ? sha256(secret) : null

  return (req) => {
    const presented = req.headers[ORIGIN_SECRET_HEADER]
    const viaCloudflare =
      expected !== null &&
      typeof presented === 'string' &&
      timingSafeEqual(sha256(presented), expected)

    // CF-Connecting-IP can be forged by anyone who reaches Fly directly, so it
    // counts only when the secret matched.
    const clientIp = viaCloudflare
      ? req.headers['cf-connecting-ip']
      : req.headers['fly-client-ip']

    removeHeader(req, ORIGIN_SECRET_HEADER)
    removeHeader(req, CLIENT_IP_HEADER)
    if (typeof clientIp === 'string') {
      req.headers[CLIENT_IP_HEADER] = clientIp
      req.rawHeaders.push(CLIENT_IP_HEADER, clientIp)
    }

    if (expected === null || viaCloudflare) return true

    const path = (req.url ?? '').split('?', 1)[0]
    if (EXEMPT_PATHS.has(path)) return true
    warn(
      `[origin-guard] ${enforce ? 'rejected' : 'would reject'} ${req.method} ${path} host=${req.headers.host ?? '-'}`,
    )
    return !enforce
  }
}
