import { parseDateRange } from '~/app/libs/date-utils'
import dayjs from '~/app/libs/dayjs'
import type { DateTimeRange } from '~/app/services/pr-query/scope.server'

/**
 * The week a Throughput page shows (from the `from` / `to` search params, in
 * the org's time zone) and the week before it, as UTC ranges for the queries.
 */
export function parseThroughputWeek(
  searchParams: URLSearchParams,
  timezone: string,
) {
  const week = parseDateRange(
    searchParams.get('from'),
    searchParams.get('to'),
    timezone,
  )
  // Shift the calendar dates, not the instants: across a daylight saving
  // change the previous week starts at a different UTC offset.
  const weekBefore = (day: typeof week.from) =>
    dayjs.utc(day.format('YYYY-MM-DD')).subtract(7, 'day').format('YYYY-MM-DD')
  const prevWeek = parseDateRange(
    weekBefore(week.from),
    weekBefore(week.to),
    timezone,
  )
  const toRange = ({ from, to }: typeof week): DateTimeRange => ({
    from: from.utc().toISOString(),
    to: to.utc().toISOString(),
  })
  return {
    weekStart: week.from.toISOString(),
    range: toRange(week),
    prevRange: toRange(prevWeek),
  }
}

/** Durations count business days only unless `businessDays=0` is set. */
export function isBusinessDaysOnly(searchParams: URLSearchParams): boolean {
  return searchParams.get('businessDays') !== '0'
}
