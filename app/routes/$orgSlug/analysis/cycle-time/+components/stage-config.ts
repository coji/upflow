import type { CycleStage } from '../+functions/aggregate'

export const STAGE_LABEL: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
}

export const STAGE_COLOR_VAR: Record<CycleStage, string> = {
  coding: 'var(--color-chart-2)',
  pickup: 'var(--color-chart-4)',
  review: 'var(--color-chart-1)',
}

export function formatSignedPct(value: number | null): string {
  if (value === null) return ''
  const sign = value >= 0 ? '+' : ''
  return `${sign}${(value * 100).toFixed(1)}%`
}

const HEAT_MAX_PERCENT = 45

/** 列の最大値に対する比率で背景を塗る。値がない / 最大が 0 のときは塗らない */
export function heatBackground(
  stage: CycleStage,
  value: number | null,
  max: number,
): string | undefined {
  if (value === null || max <= 0) return undefined
  const pct = Math.round((Math.min(value, max) / max) * HEAT_MAX_PERCENT)
  return `color-mix(in oklab, ${STAGE_COLOR_VAR[stage]} ${pct}%, transparent)`
}
