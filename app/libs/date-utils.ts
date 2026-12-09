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

export const parseDate = (date: string | null, timeZone: string) => {
  const dt = date ? dayjs(date, 'YYYY-MM-DD') : dayjs()
  return dt.tz(timeZone).startOf('day')
}

export function startOfWeekMonday(d: dayjs.Dayjs): dayjs.Dayjs {
  const day = d.day()
  const diffToMonday = day === 0 ? -6 : 1 - day
  return d.startOf('day').add(diffToMonday, 'day')
}

export function getStartOfWeek(now = new Date(), timezone: string) {
  const tzNow = dayjs(now).tz(timezone)

  const today = tzNow.startOf('day')

  const dayOfWeek = today.day()
  if (dayOfWeek === 1) {
    return today
  }
  if (dayOfWeek === 0) {
    return today.subtract(6, 'day')
  }
  return today.subtract(dayOfWeek - 1, 'day')
}

export function getEndOfWeek(now = new Date(), timezone: string) {
  const startOfWeek = getStartOfWeek(now, timezone)
  return startOfWeek.add(7, 'day').subtract(1, 'second')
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
