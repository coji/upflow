const HEAT_MAX_PERCENT = 45

/**
 * 表のヒートマップの背景色。列の最大値に対する比率で `color` を薄めて塗る。
 * 値がない / 最大が 0 以下のときは塗らない。
 */
export function heatBackground(
  color: string,
  value: number | null,
  max: number,
): string | undefined {
  if (value === null || max <= 0) return undefined
  const pct = Math.round((Math.min(value, max) / max) * HEAT_MAX_PERCENT)
  return `color-mix(in oklab, ${color} ${pct}%, transparent)`
}
