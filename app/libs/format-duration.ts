/**
 * Every duration on screen is written by one rule: the durations shown
 * together (a screen) share one unit, picked by the largest of them. Days once
 * any of them reaches a day, hours once any reaches an hour, else minutes. So
 * the same value never reads "0.7d" in one place and "17.3h" in another, and a
 * row never mixes hours and days. A value shown alone is its own group.
 *
 * Durations are passed in days, the unit the cycle-time columns are stored in.
 */
export type DurationUnit = 'd' | 'h' | 'm'

const DAYS_PER_UNIT: Record<DurationUnit, number> = {
  d: 1,
  h: 1 / 24,
  m: 1 / (24 * 60),
}

/** Decimal places each unit is written with. */
const DECIMALS: Record<DurationUnit, number> = { d: 1, h: 1, m: 0 }

/** The smallest step a value written in `unit` can show, in days. */
export function durationPrecision(unit: DurationUnit): number {
  return DAYS_PER_UNIT[unit] / 10 ** DECIMALS[unit]
}

const roundTo = (value: number, decimals: number) =>
  Math.round(value * 10 ** decimals) / 10 ** decimals

/** How `days` reads in `unit` once rounded (for picking a unit). */
const shownIn = (days: number, unit: DurationUnit) =>
  roundTo(days / DAYS_PER_UNIT[unit], DECIMALS[unit])

/**
 * The unit for durations shown together: the largest one decides, as it reads
 * once rounded (23.96 hours reads as 24.0h, so it is written in days).
 */
export function durationUnitFor(
  values: Iterable<number | null | undefined>,
): DurationUnit {
  let max = 0
  for (const v of values) {
    if (v != null && Number.isFinite(v)) max = Math.max(max, Math.abs(v))
  }
  if (shownIn(max, 'h') >= 24) return 'd'
  if (shownIn(max, 'm') >= 60) return 'h'
  return 'm'
}

/**
 * `days` written in `unit` (by default the unit the value would pick alone).
 * A non-zero value too small for the unit reads "<0.1d", never "0.0d".
 */
export function formatDuration(
  days: number | null | undefined,
  unit: DurationUnit = durationUnitFor([days]),
): string {
  if (days == null || !Number.isFinite(days)) return '—'
  const decimals = DECIMALS[unit]
  const shown = shownIn(Math.abs(days), unit)
  if (shown === 0 && days !== 0) {
    return `<${(1 / 10 ** decimals).toFixed(decimals)}${unit}`
  }
  const sign = days < 0 && shown !== 0 ? '-' : ''
  return `${sign}${shown.toFixed(decimals)}${unit}`
}

/** A change in duration: "+" before an increase that shows as non-zero. */
export function formatSignedDuration(
  days: number | null | undefined,
  unit: DurationUnit = durationUnitFor([days]),
): string {
  const formatted = formatDuration(days, unit)
  return days != null && days > 0 && shownIn(days, unit) > 0
    ? `+${formatted}`
    : formatted
}

/**
 * Round axis ticks for durations up to `maxDays`, in days: steps of 1, 2 or 5
 * (times a power of ten) in `unit`, from 0 to the first tick at or past the
 * maximum, about `count` intervals.
 */
export function durationTicks(
  maxDays: number,
  unit: DurationUnit,
  count = 4,
): number[] {
  const max = Number.isFinite(maxDays) ? maxDays / DAYS_PER_UNIT[unit] : 0
  if (max <= 0) return [0]
  const rough = max / count
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step =
    [1, 2, 5, 10].map((f) => f * magnitude).find((s) => s >= rough) ??
    10 * magnitude
  const intervals = Math.ceil(roundTo(max / step, 9))
  return Array.from(
    { length: intervals + 1 },
    (_, i) => roundTo(i * step, 9) * DAYS_PER_UNIT[unit],
  )
}

/** A tick label: the value in `unit` without a trailing ".0" ("2d", "1.5d"). */
export function formatDurationTick(days: number, unit: DurationUnit): string {
  const value = roundTo(days / DAYS_PER_UNIT[unit], 2)
  return `${value}${unit}`
}
