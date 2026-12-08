import type { Basis, CycleStage } from '../+functions/aggregate'

export const STAGE_LABEL: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
  deploy: 'Deploy',
}

export const STAGE_COLOR_VAR: Record<CycleStage, string> = {
  coding: 'var(--color-chart-2)',
  pickup: 'var(--color-chart-4)',
  review: 'var(--color-chart-1)',
  deploy: 'var(--color-chart-3)',
}

/** 基準ごとの言い回し */
export const BASIS_COPY: Record<
  Basis,
  { event: string; eventPast: string; span: string; none: string }
> = {
  merge: {
    event: 'merge',
    eventPast: 'Merged',
    span: 'first commit → merge',
    none: 'No merged pull requests match.',
  },
  release: {
    event: 'release',
    eventPast: 'Released',
    span: 'first commit → release',
    none: 'No released pull requests match.',
  },
}

export function formatSignedPct(value: number | null): string {
  if (value === null) return ''
  const sign = value >= 0 ? '+' : ''
  return `${sign}${(value * 100).toFixed(1)}%`
}
