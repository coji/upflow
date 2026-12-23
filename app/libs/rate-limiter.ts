export interface RateLimitWindow {
  windowMs: number
  max: number
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number }

interface Counter {
  count: number
  resetAt: number
}

const SWEEP_INTERVAL_MS = 60_000

/**
 * Fixed-window counter held in memory. A request has to fit in every window,
 * so a short window stops bursts and a long one stops slow, steady scraping.
 * Counters are per process, which is enough while the app runs on one machine.
 */
export const createRateLimiter = (
  windows: RateLimitWindow[],
  now: () => number = Date.now,
) => {
  const counters = windows.map(() => new Map<string, Counter>())
  let nextSweepAt = now() + SWEEP_INTERVAL_MS

  const sweep = (at: number) => {
    if (at < nextSweepAt) return
    nextSweepAt = at + SWEEP_INTERVAL_MS
    for (const map of counters) {
      for (const [key, counter] of map) {
        if (counter.resetAt <= at) map.delete(key)
      }
    }
  }

  return {
    consume: (key: string): RateLimitResult => {
      const at = now()
      sweep(at)

      const current = windows.map(({ windowMs }, i) => {
        const existing = counters[i].get(key)
        if (existing && existing.resetAt > at) return existing
        const fresh = { count: 0, resetAt: at + windowMs }
        counters[i].set(key, fresh)
        return fresh
      })

      const exceeded = current.filter((c, i) => c.count >= windows[i].max)
      if (exceeded.length > 0) {
        const resetAt = Math.max(...exceeded.map((c) => c.resetAt))
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil((resetAt - at) / 1000),
        }
      }
      for (const counter of current) counter.count++
      return { allowed: true }
    },
  }
}
