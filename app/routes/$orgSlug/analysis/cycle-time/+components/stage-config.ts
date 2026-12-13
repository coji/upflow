import type { Basis, CycleStage } from '../+functions/aggregate'
import { m } from '~/app/paraglide/messages'

export const STAGE_LABEL: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
  deploy: 'Deploy',
}

/** One neutral ramp in stage order (see --stage-* in globals.css); hue is reserved for PR age and size */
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
  /** 計測区間 ("first commit → merge") */
  span: string
  /** 該当 PR が無いときの文 */
  none: string
  /** 日付列の見出し ("Merged") */
  eventPast: string
  /** 週で絞ったときのチップ ("Week merged") */
  weekKind: string
  /** 週ごとの PR 数の系列名 ("PRs merged") */
  prCount: string
  /** 週ごとの推移グラフの説明 */
  trendDescription: (aggregate: string) => string
}

/** 基準ごとの言い回し。表示する言語で組み立てるので、描画のたびに呼ぶ */
export function basisCopy(basis: Basis): BasisCopy {
  return basis === 'merge'
    ? {
        span: m.ct_span_merge(),
        none: m.ct_none_merge(),
        eventPast: m.ct_event_merge(),
        weekKind: m.ct_week_kind_merge(),
        prCount: m.ct_pr_count_merge(),
        trendDescription: (aggregate) =>
          m.ct_trend_description_merge({ aggregate }),
      }
    : {
        span: m.ct_span_release(),
        none: m.ct_none_release(),
        eventPast: m.ct_event_release(),
        weekKind: m.ct_week_kind_release(),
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
