import dayjs from '~/app/libs/dayjs'

export function calcSinceDate(
  periodMonths: number | 'all',
  timezone: string,
): string {
  if (periodMonths === 'all') return '2000-01-01T00:00:00.000Z'
  return dayjs
    .utc()
    .tz(timezone)
    .subtract(periodMonths, 'month')
    .startOf('day')
    .utc()
    .toISOString()
}

/**
 * 00:00 on `date` (`YYYY-MM-DD`) as a calendar day in `timeZone`, or null when
 * `date` is not a real calendar date.
 */
export function parseDate(date: string, timeZone: string): dayjs.Dayjs | null {
  if (!isCalendarDate(date)) return null
  return dayjs.tz(date, timeZone)
}

export function startOfWeekMonday(d: dayjs.Dayjs): dayjs.Dayjs {
  const day = d.day()
  const diffToMonday = day === 0 ? -6 : 1 - day
  return d.startOf('day').add(diffToMonday, 'day')
}

/** `date` (`YYYY-MM-DD`) moved by whole calendar days. */
function addCalendarDays(date: string, days: number): string {
  return dayjs.utc(date).add(days, 'day').format('YYYY-MM-DD')
}

// Week arithmetic below works on calendar dates and converts to an instant
// last, so a week that crosses a daylight saving change keeps the right
// offset at each end.

/** Monday 00:00 of the week containing `now`, in `timezone`. */
export function getStartOfWeek(now = new Date(), timezone: string) {
  const today = dayjs(now).tz(timezone).format('YYYY-MM-DD')
  const daysSinceMonday = (dayjs.utc(today).day() + 6) % 7
  return dayjs.tz(addCalendarDays(today, -daysSinceMonday), timezone)
}

/** One second before the Monday after the week containing `now`. */
export function getEndOfWeek(now = new Date(), timezone: string) {
  const monday = getStartOfWeek(now, timezone).format('YYYY-MM-DD')
  return dayjs.tz(addCalendarDays(monday, 7), timezone).subtract(1, 'second')
}

/**
 * The days `from` to `to` (`YYYY-MM-DD`, both inclusive) in `timeZone`, ending
 * one second before the day after `to`. The current week when either is
 * missing or not a calendar date.
 */
export function parseDateRange(
  from: string | null,
  to: string | null,
  timeZone: string,
): { from: dayjs.Dayjs; to: dayjs.Dayjs } {
  const start = from === null ? null : parseDate(from, timeZone)
  const end = to === null ? null : parseDate(to, timeZone)
  if (start === null || end === null) {
    return {
      from: getStartOfWeek(undefined, timeZone),
      to: getEndOfWeek(undefined, timeZone),
    }
  }
  // The day after `to`, taken as a calendar date and not as +24h: on a
  // daylight saving day the last day of the range is 23 or 25 hours long.
  const dayAfterEnd = dayjs.tz(
    addCalendarDays(end.format('YYYY-MM-DD'), 1),
    timeZone,
  )
  return { from: start, to: dayAfterEnd.subtract(1, 'second') }
}

/** True for a real calendar date written as `YYYY-MM-DD` (rejects `2026-02-30`). */
export function isCalendarDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    dayjs.utc(value).format('YYYY-MM-DD') === value
  )
}

const STORED_UTC_FORMAT = 'YYYY-MM-DDTHH:mm:ss[Z]'

/** The current time in the stored form `2026-12-09T02:56:35Z`. */
export function storedUtcNow(): string {
  return dayjs.utc().format(STORED_UTC_FORMAT)
}

/**
 * The UTC instant of 00:00 on `date` (`YYYY-MM-DD`) in `timeZone`, in the
 * stored form `2026-12-08T15:00:00Z`.
 */
export function startOfDateInTimezone(date: string, timeZone: string): string {
  return dayjs.tz(date, timeZone).utc().format(STORED_UTC_FORMAT)
}
