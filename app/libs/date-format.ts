import type { Dayjs } from 'dayjs'
import type { Locale } from '~/app/libs/locale'

/**
 * Every date the screens show, by kind. One format per kind and language, so
 * the same day reads the same way on every page.
 * - monthDay: inside a period the page already names (chart axes, week ranges, a PR list for a period)
 * - monthDayTime: an event inside such a period (activity on the member page)
 * - fullDate / fullDateTime: a date on its own, which can be in another year (joined, created at)
 */
const DATE_FORMATS = {
  monthDay: { ja: 'M月D日', en: 'MMM D' },
  monthDayTime: { ja: 'M月D日 HH:mm', en: 'MMM D, HH:mm' },
  fullDate: { ja: 'YYYY年M月D日', en: 'MMM D, YYYY' },
  fullDateTime: { ja: 'YYYY年M月D日 HH:mm', en: 'MMM D, YYYY, HH:mm' },
} as const satisfies Record<string, Record<Locale, string>>

export type DateFormatKind = keyof typeof DATE_FORMATS

/** Formats a date already converted to the org's time zone. */
export function formatDate(
  date: Dayjs,
  kind: DateFormatKind,
  locale: Locale,
): string {
  return date.locale(locale).format(DATE_FORMATS[kind][locale])
}

/** "12月7日 – 12月13日" / "Dec 7 – Dec 13" */
export function formatDateRange(
  start: Dayjs,
  end: Dayjs,
  locale: Locale,
): string {
  return `${formatDate(start, 'monthDay', locale)} – ${formatDate(end, 'monthDay', locale)}`
}
