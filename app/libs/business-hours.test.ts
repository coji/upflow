import { describe, expect, test } from 'vitest'
import { calculateBusinessHours } from './business-hours'

describe('calculateBusinessHours', () => {
  test('returns 0 when start equals end', () => {
    const result = calculateBusinessHours(
      '2024-01-15T10:00:00+09:00',
      '2024-01-15T10:00:00+09:00',
    )
    expect(result).toBe(0)
  })

  test('returns 0 when start is after end', () => {
    const result = calculateBusinessHours(
      '2024-01-15T12:00:00+09:00',
      '2024-01-15T10:00:00+09:00',
    )
    expect(result).toBe(0)
  })

  test('calculates hours within a single weekday', () => {
    const result = calculateBusinessHours(
      '2024-01-15T10:00:00+09:00',
      '2024-01-15T18:00:00+09:00',
    )
    expect(result).toBe(8)
  })

  test('returns 0 for weekend days', () => {
    const result = calculateBusinessHours(
      '2024-01-13T10:00:00+09:00',
      '2024-01-13T18:00:00+09:00',
    )
    expect(result).toBe(0)
  })

  test('returns 0 for Sunday', () => {
    const result = calculateBusinessHours(
      '2024-01-14T10:00:00+09:00',
      '2024-01-14T18:00:00+09:00',
    )
    expect(result).toBe(0)
  })

  test('returns 0 for a Japanese holiday falling on a weekend', () => {
    const result = calculateBusinessHours(
      '2024-02-11T10:00:00+09:00',
      '2024-02-11T18:00:00+09:00',
    )
    expect(result).toBe(0)
  })

  test('returns 0 for a Japanese holiday (New Year)', () => {
    const result = calculateBusinessHours(
      '2024-01-01T10:00:00+09:00',
      '2024-01-01T18:00:00+09:00',
    )
    expect(result).toBe(0)
  })

  test('calculates hours across multiple weekdays', () => {
    const result = calculateBusinessHours(
      '2024-01-15T10:00:00+09:00',
      '2024-01-17T10:00:00+09:00',
    )
    expect(result).toBeCloseTo(48, 0)
  })

  test('skips weekends in multi-day range', () => {
    const result = calculateBusinessHours(
      '2024-01-12T00:00:00+09:00',
      '2024-01-15T00:00:00+09:00',
    )
    expect(result).toBeCloseTo(24, 0)
  })

  test('handles a full business week (Mon-Fri)', () => {
    const result = calculateBusinessHours(
      '2024-01-15T00:00:00+09:00',
      '2024-01-20T00:00:00+09:00',
    )
    expect(result).toBeCloseTo(120, 0)
  })

  test('handles a long range efficiently (1 year)', () => {
    const start = performance.now()
    const result = calculateBusinessHours(
      '2023-01-01T00:00:00+09:00',
      '2024-01-01T00:00:00+09:00',
    )
    const elapsed = performance.now() - start

    expect(elapsed).toBeLessThan(100)
    expect(result).toBeGreaterThan(200 * 24)
    expect(result).toBeLessThan(262 * 24)
  })

  test('handles a very long range efficiently (5 years)', () => {
    const start = performance.now()
    const result = calculateBusinessHours(
      '2020-01-01T00:00:00+09:00',
      '2025-01-01T00:00:00+09:00',
    )
    const elapsed = performance.now() - start

    expect(elapsed).toBeLessThan(100)
    expect(result).toBeGreaterThan(1000 * 24)
  })
})
