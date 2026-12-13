import type { Basis, CycleStage } from '../+functions/aggregate'
import { m } from '~/app/paraglide/messages'

export const STAGE_LABEL: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
  deploy: 'Deploy',
}

export const STAGE_COLOR_VAR: Record<CycleStage, string> = {
  coding: 'var(--color-stage-coding)',
  pickup: 'var(--color-stage-pickup)',
  review: 'var(--color-stage-review)',
  deploy: 'var(--color-stage-deploy)',
}

const STAGES: CycleStage[] = ['coding', 'pickup', 'review', 'deploy']

/**
 * CSS variable overrides that light up the dominant stage and mute the
 * rest. Set on a wrapper: every chart, bar and legend inside reads
 * `--color-stage-*`, so all of them follow without knowing about it.
 * With no dominant stage the plain ramp is kept.
 */
export function stageFocusStyle(
  dominant: CycleStage | null,
): Record<string, string> {
  if (dominant === null) return {}
  return Object.fromEntries(
    STAGES.map((stage) => [
      `--color-stage-${stage}`,
      stage === dominant ? 'var(--stage-focus)' : `var(--stage-muted-${stage})`,
    ]),
  )
}

interface BasisCopy {
  /** Page title, matching the sidebar entry for this basis. */
  title: string
  span: string
  emptyMessage: string
  dateColumnLabel: string
  weekChipLabel: string
  prCount: string
  trendDescription: (aggregate: string) => string
}

/** 基準ごとの言い回し。表示する言語で組み立てるので、描画のたびに呼ぶ */
export function basisCopy(basis: Basis): BasisCopy {
  return basis === 'merge'
    ? {
        title: 'Cycle Time',
        span: m.ct_span_merge(),
        emptyMessage: m.ct_none_merge(),
        dateColumnLabel: m.ct_event_merge(),
        weekChipLabel: m.ct_week_kind_merge(),
        prCount: m.ct_pr_count_merge(),
        trendDescription: (aggregate) =>
          m.ct_trend_description_merge({ aggregate }),
      }
    : {
        title: 'Release Cycle Time',
        span: m.ct_span_release(),
        emptyMessage: m.ct_none_release(),
        dateColumnLabel: m.ct_event_release(),
        weekChipLabel: m.ct_week_kind_release(),
        prCount: m.ct_pr_count_release(),
        trendDescription: (aggregate) =>
          m.ct_trend_description_release({ aggregate }),
      }
}

export function formatSignedPct(value: number | null): string {
  if (value === null) return ''
  const sign = value >= 0 ? '+' : ''
  return `${sign}${(value * 100).toFixed(1)}%`
}
