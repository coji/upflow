import { describe, expect, test } from 'vitest'
import {
  formatDuration,
  formatDurationFromHours,
  durationScaleFor,
  formatDurationScaled,
  formatDurationTick,
  formatSignedDuration,
} from './format-duration'

const MIN = 1 / (24 * 60)
const HOUR = 1 / 24

describe('formatDuration', () => {
  test.each([
    [0, '0m'],
    [0.4 * MIN, '0m'],
    [1 * MIN, '1m'],
    [45 * MIN, '45m'],
    [59.4 * MIN, '59m'],
    [59.7 * MIN, '1.0h'],
    [1 * HOUR, '1.0h'],
    [3.8 * HOUR, '3.8h'],
    [23.94 * HOUR, '23.9h'],
    [23.96 * HOUR, '1.0d'],
    [1, '1.0d'],
    [2.54, '2.5d'],
    [30, '30.0d'],
    [-3 * HOUR, '-3.0h'],
    [-1.5, '-1.5d'],
  ])('%f days → %s', (days, expected) => {
    expect(formatDuration(days)).toBe(expected)
  })

  test('missing or non-finite values render as a dash', () => {
    expect(formatDuration(null)).toBe('—')
    expect(formatDuration(undefined)).toBe('—')
    expect(formatDuration(Number.NaN)).toBe('—')
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatDurationFromHours', () => {
  test.each([
    [0.5, '30m'],
    [5, '5.0h'],
    [36, '1.5d'],
  ])('%f hours → %s', (hours, expected) => {
    expect(formatDurationFromHours(hours)).toBe(expected)
  })
})

describe('formatSignedDuration', () => {
  test('adds + for positive, keeps - for negative, none for zero', () => {
    expect(formatSignedDuration(2 * HOUR)).toBe('+2.0h')
    expect(formatSignedDuration(-2 * HOUR)).toBe('-2.0h')
    expect(formatSignedDuration(0)).toBe('0m')
    expect(formatSignedDuration(0.2 * MIN)).toBe('0m')
    expect(formatSignedDuration(null)).toBe('—')
  })
})

describe('formatDurationTick', () => {
  test('drops trailing .0', () => {
    expect(formatDurationTick(12 * HOUR)).toBe('12h')
    expect(formatDurationTick(2)).toBe('2d')
    expect(formatDurationTick(1.5)).toBe('1.5d')
    expect(formatDurationTick(30 * MIN)).toBe('30m')
  })
})

describe('durationScaleFor / formatDurationScaled', () => {
  test('a column below a day keeps the automatic unit', () => {
    const scale = durationScaleFor([0.25, 0.5, null])
    expect(scale).toBe('auto')
    expect(formatDurationScaled(0.25, scale)).toBe('6.0h')
  })

  test('a column that reaches a day is written in days throughout', () => {
    const scale = durationScaleFor([0.9, 1.4, undefined])
    expect(scale).toBe('days')
    expect(formatDurationScaled(0.9, scale)).toBe('0.9d')
    expect(formatDurationScaled(1.4, scale)).toBe('1.4d')
    expect(formatDurationScaled(0, scale)).toBe('0.0d')
    expect(formatDurationScaled(0.01, scale)).toBe('<0.1d')
    expect(formatDurationScaled(null, scale)).toBe('—')
  })
})
