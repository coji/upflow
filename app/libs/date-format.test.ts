import { describe, expect, test } from 'vitest'
import { formatDate, formatDateRange } from './date-format'
import dayjs from './dayjs'

// 2026-12-09 05:07 UTC is 14:07 the same day in Tokyo
const at = dayjs.utc('2026-12-09T05:07:00Z').tz('Asia/Tokyo')

describe('formatDate', () => {
  test.each([
    ['monthDay', 'ja', '12月9日'],
    ['monthDay', 'en', 'Dec 9'],
    ['monthDayTime', 'ja', '12月9日 14:07'],
    ['monthDayTime', 'en', 'Dec 9, 14:07'],
    ['fullDate', 'ja', '2026年12月9日'],
    ['fullDate', 'en', 'Dec 9, 2026'],
    ['fullDateTime', 'ja', '2026年12月9日 14:07'],
    ['fullDateTime', 'en', 'Dec 9, 2026, 14:07'],
  ] as const)('%s in %s', (kind, locale, expected) => {
    expect(formatDate(at, kind, locale)).toBe(expected)
  })

  test('shows the time in the time zone the date carries', () => {
    expect(
      formatDate(
        dayjs.utc('2026-12-09T20:00:00Z').tz('Asia/Tokyo'),
        'monthDayTime',
        'ja',
      ),
    ).toBe('12月10日 05:00')
  })

  test('does not depend on the global dayjs locale', () => {
    dayjs.locale('ja')
    try {
      expect(formatDate(at, 'monthDay', 'en')).toBe('Dec 9')
    } finally {
      dayjs.locale('en')
    }
  })
})

describe('formatDateRange', () => {
  test('joins two month-day labels', () => {
    const end = at.add(6, 'day')
    expect(formatDateRange(at, end, 'ja')).toBe('12月9日 – 12月15日')
    expect(formatDateRange(at, end, 'en')).toBe('Dec 9 – Dec 15')
  })

  test('spans a year boundary without a year', () => {
    const start = dayjs.utc('2026-12-28T00:00:00Z')
    expect(formatDateRange(start, start.add(6, 'day'), 'en')).toBe(
      'Dec 28 – Jan 3',
    )
  })
})
