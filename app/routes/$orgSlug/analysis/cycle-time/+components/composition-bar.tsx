import type { CycleStage, PrRow, StageRatio } from '../+functions/aggregate'
import { STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'
import { m } from '~/app/paraglide/messages'

interface CompositionBarProps {
  composition: StageRatio[]
}

export function CompositionBar({ composition }: CompositionBarProps) {
  const hasAny = composition.some((c) => c.ratio > 0)
  if (!hasAny) {
    return <div className="bg-muted h-2 w-full rounded" aria-hidden />
  }
  return (
    <div
      className="bg-muted/40 flex h-2 w-full overflow-hidden rounded"
      role="img"
      aria-label={m.ct_composition_aria()}
    >
      {composition.map((c) => (
        <div
          key={c.stage}
          className="h-full"
          style={{
            width: `${(c.ratio * 100).toFixed(2)}%`,
            backgroundColor: STAGE_COLOR_VAR[c.stage],
            opacity: 0.7,
          }}
          title={`${STAGE_LABEL[c.stage]} ${(c.ratio * 100).toFixed(0)}%`}
        />
      ))}
    </div>
  )
}

const STAGE_TIME_KEY = {
  coding: 'codingTime',
  pickup: 'pickupTime',
  review: 'reviewTime',
  deploy: 'deployTime',
} as const satisfies Record<CycleStage, keyof PrRow>

/**
 * Compute per-PR stage composition ratios from a row's raw stage times.
 * Null stages count as zero; when all stages are null/zero, every ratio is 0.
 */
export function compositionFromStageTimes(
  row: Pick<PrRow, (typeof STAGE_TIME_KEY)[CycleStage]>,
  stages: readonly CycleStage[],
): StageRatio[] {
  const values = stages.map((stage) => row[STAGE_TIME_KEY[stage]] ?? 0)
  const sum = values.reduce((s, v) => s + v, 0)
  return stages.map((stage, i) => ({
    stage,
    ratio: sum > 0 ? values[i] / sum : 0,
  }))
}
