import { describe, expect, test } from 'vitest'
import {
  durationPrecision,
  durationTicks,
  durationUnitFor,
  formatDuration,
  formatDurationTick,
  formatSignedDuration,
} from './format-duration'

const MIN = 1 / (24 * 60)
const HOUR = 1 / 24

describe('durationUnitFor', () => {
  test('the largest value picks the unit for the whole group', () => {
    expect(durationUnitFor([0.7, 1.4, null])).toBe('d')
    expect(durationUnitFor([2 * HOUR, 17.3 * HOUR])).toBe('h')
    expect(durationUnitFor([5 * MIN, 45 * MIN, undefined])).toBe('m')
  })

  test('the unit follows the value as it reads once rounded', () => {
    expect(durationUnitFor([23.94 * HOUR])).toBe('h')
    expect(durationUnitFor([23.96 * HOUR])).toBe('d')
    expect(durationUnitFor([59.4 * MIN])).toBe('m')
    expect(durationUnitFor([59.7 * MIN])).toBe('h')
  })

  test('negative values count by size; an empty group is minutes', () => {
    expect(durationUnitFor([-1.5, 0.1])).toBe('d')
    expect(durationUnitFor([])).toBe('m')
    expect(durationUnitFor([Number.NaN, null])).toBe('m')
  })
})

describe('formatDuration', () => {
  test('a value alone is written in its own unit', () => {
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(45 * MIN)).toBe('45m')
    expect(formatDuration(3.8 * HOUR)).toBe('3.8h')
    expect(formatDuration(23.96 * HOUR)).toBe('1.0d')
    expect(formatDuration(2.54)).toBe('2.5d')
    expect(formatDuration(-1.5)).toBe('-1.5d')
  })

  test('values in one group are written in the group unit', () => {
    const unit = durationUnitFor([17.3 * HOUR, 1.4])
    expect(formatDuration(17.3 * HOUR, unit)).toBe('0.7d')
    expect(formatDuration(1.4, unit)).toBe('1.4d')
    expect(formatDuration(0, unit)).toBe('0.0d')
  })

  test('a non-zero value too small for the unit is not written as zero', () => {
    expect(formatDuration(30 * MIN, 'd')).toBe('<0.1d')
    expect(formatDuration(2 * MIN, 'h')).toBe('<0.1h')
    expect(formatDuration(0.2 * MIN, 'm')).toBe('<1m')
    expect(formatDuration(-30 * MIN, 'd')).toBe('<0.1d')
  })

  test('missing or non-finite values render as a dash', () => {
    expect(formatDuration(null)).toBe('—')
    expect(formatDuration(undefined, 'd')).toBe('—')
    expect(formatDuration(Number.NaN)).toBe('—')
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatSignedDuration', () => {
  test('adds + only to an increase that shows', () => {
    expect(formatSignedDuration(2 * HOUR)).toBe('+2.0h')
    expect(formatSignedDuration(-2 * HOUR)).toBe('-2.0h')
    expect(formatSignedDuration(0.3, 'd')).toBe('+0.3d')
    expect(formatSignedDuration(0)).toBe('0m')
    expect(formatSignedDuration(30 * MIN, 'd')).toBe('<0.1d')
    expect(formatSignedDuration(null)).toBe('—')
  })
})

describe('durationPrecision', () => {
  test('is the last digit each unit shows, in days', () => {
    expect(durationPrecision('d')).toBeCloseTo(0.1)
    expect(durationPrecision('h')).toBeCloseTo(0.1 * HOUR)
    expect(durationPrecision('m')).toBeCloseTo(MIN)
  })
})

describe('durationTicks / formatDurationTick', () => {
  const labels = (maxDays: number, unit: 'd' | 'h' | 'm') =>
    durationTicks(maxDays, unit).map((t) => formatDurationTick(t, unit))

  test('steps are round numbers in the unit, from zero past the maximum', () => {
    expect(labels(7.5, 'd')).toEqual(['0d', '2d', '4d', '6d', '8d'])
    expect(labels(17.3 * HOUR, 'h')).toEqual(['0h', '5h', '10h', '15h', '20h'])
    expect(labels(0.8, 'd')).toEqual(['0d', '0.2d', '0.4d', '0.6d', '0.8d'])
    expect(labels(40 * MIN, 'm')).toEqual(['0m', '10m', '20m', '30m', '40m'])
  })

  test('nothing to plot leaves a single zero tick', () => {
    expect(labels(0, 'd')).toEqual(['0d'])
    expect(labels(Number.NaN, 'h')).toEqual(['0h'])
  })
})
