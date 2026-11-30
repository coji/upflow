const MINUTES_PER_DAY = 24 * 60

/**
 * Format a duration given in days with a unit that fits its magnitude, so
 * sub-day values do not collapse to "0.0d".
 *
 * - under 1 hour  → minutes, e.g. "45m"
 * - under 1 day   → hours with one decimal, e.g. "3.8h"
 * - 1 day or more → days with one decimal, e.g. "2.5d"
 *
 * The unit is chosen after rounding, so 59.7 minutes reads "1.0h" rather than
 * "60m", and 23.96 hours reads "1.0d" rather than "24.0h".
 */
export function formatDuration(days: number): string {
  if (!Number.isFinite(days)) return '—'
  const sign = days < 0 ? '-' : ''
  const minutes = Math.round(Math.abs(days) * MINUTES_PER_DAY)
  if (minutes < 60) return `${sign}${minutes}m`
  const hours = Math.round((Math.abs(days) * 24) / 0.1) * 0.1
  if (hours < 24) return `${sign}${hours.toFixed(1)}h`
  return `${sign}${Math.abs(days).toFixed(1)}d`
}

/** Same as {@link formatDuration}, for values measured in hours. */
export function formatDurationFromHours(hours: number): string {
  return formatDuration(hours / 24)
}

/** {@link formatDuration} with an explicit "+" for positive values (deltas). */
export function formatSignedDuration(days: number): string {
  const formatted = formatDuration(days)
  return days > 0 && formatted !== '0m' ? `+${formatted}` : formatted
}

/**
 * Compact form for chart axis ticks: drops a trailing ".0" so ticks read
 * "12h" / "2d" instead of "12.0h" / "2.0d".
 */
export function formatDurationTick(days: number): string {
  return formatDuration(days).replace(/\.0(?=[hd]$)/, '')
}

/** Smallest change a duration display can show: one minute, in days. */
export const DURATION_DISPLAY_PRECISION_DAYS = 1 / MINUTES_PER_DAY
