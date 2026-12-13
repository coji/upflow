import { describe, expect, test } from 'vitest'
import { isBusinessDaysOnly, parseThroughputWeek } from './week-range'

const params = (query: string) => new URLSearchParams(query)

describe('parseThroughputWeek', () => {
  test('turns the chosen week in the org time zone into UTC ranges', () => {
    expect(
      parseThroughputWeek(
        params('from=2026-03-09&to=2026-03-15'),
        'Asia/Tokyo',
      ),
    ).toEqual({
      weekStart: '2026-03-08T15:00:00.000Z',
      range: {
        from: '2026-03-08T15:00:00.000Z',
        to: '2026-03-15T14:59:59.000Z',
      },
      prevRange: {
        from: '2026-03-01T15:00:00.000Z',
        to: '2026-03-08T14:59:59.000Z',
      },
    })
  })

  test('the previous week keeps its own offset across daylight saving', () => {
    // Los Angeles moves from PST (-8) to PDT (-7) on 2026-03-08.
    expect(
      parseThroughputWeek(
        params('from=2026-03-09&to=2026-03-15'),
        'America/Los_Angeles',
      ),
    ).toMatchObject({
      range: {
        from: '2026-03-09T07:00:00.000Z',
        to: '2026-03-16T06:59:59.000Z',
      },
      prevRange: {
        from: '2026-03-02T08:00:00.000Z',
        to: '2026-03-09T06:59:59.000Z',
      },
    })
  })

  test('without a week in the URL, the previous week is the one before it', () => {
    const { range, prevRange } = parseThroughputWeek(params(''), 'UTC')
    const week = 7 * 24 * 60 * 60 * 1000
    expect(Date.parse(range.from) - Date.parse(prevRange.from)).toBe(week)
    expect(Date.parse(range.to) - Date.parse(prevRange.to)).toBe(week)
  })
})

describe('isBusinessDaysOnly', () => {
  test.each([
    ['', true],
    ['businessDays=1', true],
    ['businessDays=0', false],
  ])('%s → %s', (query, expected) => {
    expect(isBusinessDaysOnly(params(query))).toBe(expected)
  })
})
