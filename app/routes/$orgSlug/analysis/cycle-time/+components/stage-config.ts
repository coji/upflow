import {
  formatDuration,
  formatSignedDuration,
} from '~/app/libs/format-duration'
import type { CycleStage } from '../+functions/aggregate'

export const STAGE_LABEL: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
}

/**
 * Stage colors aligned with the existing chart palette. Values reference
 * `--color-chart-*` tokens defined in the Tailwind config.
 */
export const STAGE_COLOR_VAR: Record<CycleStage, string> = {
  coding: 'var(--color-chart-2)',
  pickup: 'var(--color-chart-4)',
  review: 'var(--color-chart-1)',
}

export function formatDays(value: number | null): string {
  if (value === null) return '—'
  return formatDuration(value)
}

export function formatSignedDays(value: number | null): string {
  if (value === null) return '—'
  return formatSignedDuration(value)
}

export function formatSignedPct(value: number | null): string {
  if (value === null) return ''
  const sign = value >= 0 ? '+' : ''
  return `${sign}${(value * 100).toFixed(1)}%`
}
