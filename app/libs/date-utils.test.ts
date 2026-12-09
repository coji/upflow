import { describe, expect, test } from 'vitest'
import { isCalendarDate, startOfDateInTimezone } from './date-utils'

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
