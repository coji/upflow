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
