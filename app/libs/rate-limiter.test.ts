import { describe, expect, test } from 'vitest'
import { createRateLimiter } from './rate-limiter'

const setup = () => {
  let time = 0
  const limiter = createRateLimiter(
    [
      { windowMs: 1_000, max: 2 },
      { windowMs: 10_000, max: 3 },
    ],
    () => time,
  )
  return {
    limiter,
    advance: (ms: number) => {
      time += ms
    },
  }
}

describe('createRateLimiter', () => {
  test('blocks a burst and says when to retry', () => {
    const { limiter } = setup()
    expect(limiter.consume('a')).toEqual({ allowed: true })
    expect(limiter.consume('a')).toEqual({ allowed: true })
    expect(limiter.consume('a')).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    })
  })

  test('blocks steady use through the long window', () => {
    const { limiter, advance } = setup()
    for (let i = 0; i < 3; i++) {
      expect(limiter.consume('a').allowed).toBe(true)
      advance(1_000)
    }
    expect(limiter.consume('a')).toEqual({
      allowed: false,
      retryAfterSeconds: 7,
    })
    advance(7_000)
    expect(limiter.consume('a').allowed).toBe(true)
  })

  test('counts each key on its own, also after old counters are swept', () => {
    const { limiter, advance } = setup()
    limiter.consume('a')
    limiter.consume('a')
    expect(limiter.consume('b').allowed).toBe(true)
    advance(61_000)
    expect(limiter.consume('a').allowed).toBe(true)
  })
})
