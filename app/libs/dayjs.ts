import dayjs from 'dayjs'

// Locale data only. The default locale stays `en`; screens pick the
// request's locale per call with `.locale(getLocale())`, because a global
// `dayjs.locale()` is shared by every concurrent request on the server.
import 'dayjs/locale/ja.js'

import duration from 'dayjs/plugin/duration.js'
dayjs.extend(duration)

import relativeTime from 'dayjs/plugin/relativeTime.js'
dayjs.extend(relativeTime)

import timezone from 'dayjs/plugin/timezone.js'
dayjs.extend(timezone)

import utc from 'dayjs/plugin/utc.js'
dayjs.extend(utc)

import weekday from 'dayjs/plugin/weekday.js'
dayjs.extend(weekday)

import isBetween from 'dayjs/plugin/isBetween.js'
dayjs.extend(isBetween)

export default dayjs

/** "Dec 9" / "12月9日": short month-day label in the given locale. */
export function formatMonthDay(date: dayjs.Dayjs, locale: string): string {
  return locale === 'ja'
    ? date.format('M月D日')
    : date.locale(locale).format('MMM D')
}
