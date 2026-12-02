import { describe, expect, test } from 'vitest'
import {
  computeAdvancedScanWatermark,
  SCAN_WATERMARK_CLOCK_MARGIN_MS,
} from './scan-watermark'

const LATER = '2026-03-16T15:00:00.000Z'

describe('computeAdvancedScanWatermark', () => {
  test('targeted fetch never advances the watermark', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: true,
        prsToFetch: [{ number: 101, updatedAt: '2026-03-16T13:55:00Z' }],
        savedPrNumbers: new Set([101]),
        listStartedAt: LATER,
        listComplete: true,
      }),
    ).toBeNull()
  })

  test('empty sweep leaves watermark unchanged', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [],
        savedPrNumbers: new Set(),
        listStartedAt: LATER,
        listComplete: true,
      }),
    ).toBeNull()
  })

  test('fully successful full sweep advances to max updatedAt', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [
          { number: 100, updatedAt: '2026-03-16T13:45:00Z' },
          { number: 101, updatedAt: '2026-03-16T13:55:00Z' },
          { number: 99, updatedAt: '2026-03-16T13:30:00Z' },
        ],
        savedPrNumbers: new Set([100, 101, 99]),
        listStartedAt: LATER,
        listComplete: true,
      }),
    ).toBe('2026-03-16T13:55:00Z')
  })

  test('advancement requires set membership, not just matching counts', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [
          { number: 100, updatedAt: '2026-03-16T13:45:00Z' },
          { number: 101, updatedAt: '2026-03-16T13:55:00Z' },
        ],
        savedPrNumbers: new Set([101, 999]),
        listStartedAt: LATER,
        listComplete: true,
      }),
    ).toBeNull()
  })

  test('partial failure does NOT advance the watermark', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [
          { number: 100, updatedAt: '2026-03-16T13:45:00Z' },
          { number: 101, updatedAt: '2026-03-16T13:55:00Z' },
        ],
        savedPrNumbers: new Set([101]),
        listStartedAt: LATER,
        listComplete: true,
      }),
    ).toBeNull()
  })

  test('gap-recovery scenario: full crawl after targeted webhook fetch picks up the older PR', () => {
    const targeted = computeAdvancedScanWatermark({
      isTargetedFetch: true,
      prsToFetch: [{ number: 101, updatedAt: '2026-03-16T13:55:00Z' }],
      savedPrNumbers: new Set([101]),
      listStartedAt: LATER,
      listComplete: true,
    })
    expect(targeted).toBeNull()

    const fullSweep = computeAdvancedScanWatermark({
      isTargetedFetch: false,
      prsToFetch: [
        { number: 101, updatedAt: '2026-03-16T13:55:00Z' },
        { number: 100, updatedAt: '2026-03-16T13:45:00Z' },
      ],
      savedPrNumbers: new Set([100, 101]),
      listStartedAt: LATER,
      listComplete: true,
    })
    expect(fullSweep).toBe('2026-03-16T13:55:00Z')
  })

  test('a sweep with no list start time does not advance', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [{ number: 101, updatedAt: '2026-03-16T13:55:00Z' }],
        savedPrNumbers: new Set([101]),
        listStartedAt: null,
        listComplete: true,
      }),
    ).toBeNull()
  })

  test('the watermark stays the margin before the list read', () => {
    expect(SCAN_WATERMARK_CLOCK_MARGIN_MS).toBe(5 * 60 * 1000)
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [
          { number: 101, updatedAt: '2026-03-16T13:55:05Z' },
          { number: 100, updatedAt: '2026-03-16T13:40:00Z' },
        ],
        savedPrNumbers: new Set([100, 101]),
        listStartedAt: '2026-03-16T13:55:05.123Z',
        listComplete: true,
      }),
    ).toBe('2026-03-16T13:50:05Z')
  })

  test('the cap uses the same form as GitHub updatedAt (whole seconds, Z)', () => {
    const watermark = computeAdvancedScanWatermark({
      isTargetedFetch: false,
      prsToFetch: [{ number: 101, updatedAt: '2026-03-16T13:55:05Z' }],
      savedPrNumbers: new Set([101]),
      listStartedAt: '2026-03-16T13:55:05.999Z',
      listComplete: true,
    })
    expect(watermark).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    expect('2026-03-16T13:50:05Z' <= (watermark ?? '')).toBe(true)
    expect('2026-03-16T13:50:06Z' <= (watermark ?? '')).toBe(false)
  })

  test('same-second scenario: a PR updated in the second of the list read is listed again', () => {
    const watermark = computeAdvancedScanWatermark({
      isTargetedFetch: false,
      prsToFetch: [{ number: 101, updatedAt: '2026-03-16T13:55:05Z' }],
      savedPrNumbers: new Set([101]),
      listStartedAt: '2026-03-16T13:55:05.200Z',
      listComplete: true,
    })
    expect(watermark).toBe('2026-03-16T13:50:05Z')
    const nextSweepStopsAt = (updatedAt: string) =>
      watermark !== null && updatedAt <= watermark
    expect(nextSweepStopsAt('2026-03-16T13:55:05Z')).toBe(false)
  })

  test('a PR list with gaps (GraphQL partial error) never advances', () => {
    expect(
      computeAdvancedScanWatermark({
        isTargetedFetch: false,
        prsToFetch: [
          { number: 1, updatedAt: '2026-03-16T13:00:00Z' },
          { number: 2, updatedAt: '2026-03-16T13:10:00Z' },
        ],
        savedPrNumbers: new Set([1, 2]),
        listStartedAt: LATER,
        listComplete: false,
      }),
    ).toBeNull()
  })
})
