import { describe, expect, test } from 'vitest'
import {
  isCalendarDate,
  parseDate,
  getEndOfWeek,
  getStartOfWeek,
  parseDateRange,
  startOfDateInTimezone,
} from './date-utils'

describe('startOfDateInTimezone', () => {
  test('returns the UTC instant of local midnight', () => {
    expect(startOfDateInTimezone('2026-12-09', 'Asia/Tokyo')).toBe(
      '2026-12-08T15:00:00Z',
    )
    expect(startOfDateInTimezone('2026-12-09', 'UTC')).toBe(
      '2026-12-09T00:00:00Z',
    )
  })

  test('uses the offset in effect at midnight on DST change days', () => {
    // DST starts at 02:00 on 2026-03-08 and ends at 02:00 on 2026-11-01
    expect(startOfDateInTimezone('2026-03-08', 'America/New_York')).toBe(
      '2026-03-08T05:00:00Z',
    )
    expect(startOfDateInTimezone('2026-11-01', 'America/New_York')).toBe(
      '2026-11-01T04:00:00Z',
    )
  })
})

describe('isCalendarDate', () => {
  test.each(['2026-12-09', '2028-02-29'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true)
  })

  test.each(['2026-02-30', '2026-13-01', '2026-12-9', '', 'today'])(
    'rejects %j',
    (value) => {
      expect(isCalendarDate(value)).toBe(false)
    },
  )
})

describe('parseDate', () => {
  test('reads the date as a calendar day in a time zone west of UTC', () => {
    expect(
      parseDate('2026-12-14', 'America/Los_Angeles')?.utc().toISOString(),
    ).toBe('2026-12-14T08:00:00.000Z')
  })

  test('reads the date as a calendar day in a time zone east of UTC', () => {
    expect(parseDate('2026-12-14', 'Asia/Tokyo')?.utc().toISOString()).toBe(
      '2026-12-13T15:00:00.000Z',
    )
  })

  test('returns null for a value that is not a calendar date', () => {
    expect(parseDate('2026-02-30', 'Asia/Tokyo')).toBeNull()
    expect(parseDate('not-a-date', 'Asia/Tokyo')).toBeNull()
  })
})

describe('getStartOfWeek / getEndOfWeek', () => {
  const iso = (d: { utc: () => { toISOString: () => string } }) =>
    d.utc().toISOString()

  test('a week that starts before a DST change ends after it', () => {
    // Los Angeles springs forward on Sunday 2026-03-08.
    const now = new Date('2026-03-05T12:00:00Z')
    expect(iso(getStartOfWeek(now, 'America/Los_Angeles'))).toBe(
      '2026-03-02T08:00:00.000Z',
    )
    expect(iso(getEndOfWeek(now, 'America/Los_Angeles'))).toBe(
      '2026-03-09T06:59:59.000Z',
    )
  })

  test('Sunday belongs to the week that started the Monday before', () => {
    const sunday = new Date('2026-03-08T20:00:00Z')
    expect(iso(getStartOfWeek(sunday, 'America/Los_Angeles'))).toBe(
      '2026-03-02T08:00:00.000Z',
    )
    expect(iso(getStartOfWeek(sunday, 'Asia/Tokyo'))).toBe(
      '2026-03-08T15:00:00.000Z',
    )
  })
})

describe('parseDateRange', () => {
  test('covers both days whole in the time zone', () => {
    const range = parseDateRange(
      '2026-12-14',
      '2026-12-20',
      'America/Los_Angeles',
    )
    expect(range.from.utc().toISOString()).toBe('2026-12-14T08:00:00.000Z')
    expect(range.to.utc().toISOString()).toBe('2026-12-21T07:59:59.000Z')
  })

  test('ends at the next local midnight when the last day is a DST change day', () => {
    // Los Angeles springs forward on 2026-03-08 (23 hours) and falls back
    // on 2026-11-01 (25 hours).
    expect(
      parseDateRange('2026-03-02', '2026-03-08', 'America/Los_Angeles')
        .to.utc()
        .toISOString(),
    ).toBe('2026-03-09T06:59:59.000Z')
    expect(
      parseDateRange('2026-10-26', '2026-11-01', 'America/Los_Angeles')
        .to.utc()
        .toISOString(),
    ).toBe('2026-11-02T07:59:59.000Z')
  })

  test('falls back to the current week when a date is missing or invalid', () => {
    const currentWeek = parseDateRange(null, null, 'Asia/Tokyo')
    for (const range of [
      parseDateRange('2026-12-14', null, 'Asia/Tokyo'),
      parseDateRange('2026-12-14', 'garbage', 'Asia/Tokyo'),
    ]) {
      expect(range.from.toISOString()).toBe(currentWeek.from.toISOString())
      expect(range.to.toISOString()).toBe(currentWeek.to.toISOString())
    }
  })
})
