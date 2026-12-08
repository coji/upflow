import type { ReleaseStage } from '../+functions/aggregate'

export const RELEASE_STAGE_LABEL: Record<ReleaseStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
  deploy: 'Deploy',
}

// Coding / Pickup / Review は Cycle Time 画面と同じ色
export const RELEASE_STAGE_COLOR_VAR: Record<ReleaseStage, string> = {
  coding: 'var(--color-chart-2)',
  pickup: 'var(--color-chart-4)',
  review: 'var(--color-chart-1)',
  deploy: 'var(--color-chart-3)',
}
