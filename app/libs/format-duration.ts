const MINUTES_PER_DAY = 24 * 60

export const DURATION_DISPLAY_PRECISION_DAYS = 1 / MINUTES_PER_DAY

export function formatDuration(days: number | null | undefined): string {
  if (days == null || !Number.isFinite(days)) return '—'
  const sign = days < 0 ? '-' : ''
  const abs = Math.abs(days)
  const minutes = Math.round(abs * MINUTES_PER_DAY)
  if (minutes < 60) return `${sign}${minutes}m`
  const hours = Math.round(abs * 24 * 10) / 10
  if (hours < 24) return `${sign}${hours.toFixed(1)}h`
  return `${sign}${abs.toFixed(1)}d`
}

export function formatDurationFromHours(hours: number): string {
  return formatDuration(hours / 24)
}

export function formatSignedDuration(days: number | null | undefined): string {
  const formatted = formatDuration(days)
  return days != null && days > 0 && formatted !== '0m'
    ? `+${formatted}`
    : formatted
}

export function formatDurationTick(days: number): string {
  return formatDuration(days).replace(/\.0(?=[hd]$)/, '')
}

/**
 * How a column of durations is written. A column whose values reach a day
 * is written in days throughout, so "21.6h" never sits above "1.4d".
 */
export type DurationScale = 'auto' | 'days'

export function durationScaleFor(
  values: ReadonlyArray<number | null | undefined>,
): DurationScale {
  return values.some((v) => v != null && Number.isFinite(v) && Math.abs(v) >= 1)
    ? 'days'
    : 'auto'
}

export function formatDurationScaled(
  days: number | null | undefined,
  scale: DurationScale,
): string {
  if (scale === 'auto') return formatDuration(days)
  if (days == null || !Number.isFinite(days)) return '—'
  const sign = days < 0 ? '-' : ''
  const abs = Math.abs(days)
  if (abs > 0 && abs < 0.05) return `${sign}<0.1d`
  return `${sign}${abs.toFixed(1)}d`
}
