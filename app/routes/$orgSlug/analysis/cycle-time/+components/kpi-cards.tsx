import {
  formatDuration,
  formatSignedDuration,
  type DurationUnit,
} from '~/app/libs/format-duration'
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from 'lucide-react'
import { StatCard } from '~/app/components/stat-card'
import { cn } from '~/app/libs/utils'
import type {
  CycleTimeDelta,
  CycleTimeKpi,
  MetricMode,
} from '../+functions/aggregate'
import { STAGE_LABEL, formatSignedPct } from './stage-config'
import { m } from '~/app/paraglide/messages'

interface KpiCardsProps {
  kpi: CycleTimeKpi
  mode: MetricMode
  unit: DurationUnit
  comparison: { label: string } | { none: string }
}

export function KpiCards({ kpi, mode, unit, comparison }: KpiCardsProps) {
  const comparisonLabel = 'label' in comparison ? comparison.label : null
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const focusLabel = STAGE_LABEL[kpi.focusStage]
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <StatCard value={formatDuration(kpi.total, unit)} label={totalLabel}>
          {comparisonLabel !== null && (
            <DeltaBadge delta={kpi.totalDelta} unit={unit} deltaInversed />
          )}
        </StatCard>
        <StatCard value={kpi.prCount} label={m.ct_kpi_prs()}>
          {comparisonLabel !== null && (
            <DeltaBadge delta={kpi.prCountDelta} unit={unit} countMode />
          )}
        </StatCard>
        <StatCard
          value={formatDuration(kpi.focus, unit)}
          label={
            mode === 'median'
              ? m.ct_kpi_focus_median({ stage: focusLabel })
              : m.ct_kpi_focus_average({ stage: focusLabel })
          }
        >
          {comparisonLabel !== null && (
            <DeltaBadge delta={kpi.focusDelta} unit={unit} deltaInversed />
          )}
        </StatCard>
      </div>
      <p className="text-muted-foreground text-xs">
        {'label' in comparison
          ? m.ct_kpi_compared_with({ label: comparison.label })
          : comparison.none}
      </p>
    </div>
  )
}

function DeltaBadge({
  delta,
  unit,
  deltaInversed,
  countMode,
}: {
  delta: CycleTimeDelta
  unit: DurationUnit
  deltaInversed?: boolean
  countMode?: boolean
}) {
  if (delta.diff === null) {
    return <div className="text-muted-foreground text-xs">—</div>
  }
  const sign = delta.diff > 0 ? 'up' : delta.diff < 0 ? 'down' : 'flat'

  let tone: 'good' | 'bad' | 'neutral' = 'neutral'
  if (!countMode && sign !== 'flat') {
    if (deltaInversed) {
      tone = sign === 'down' ? 'good' : 'bad'
    } else {
      tone = sign === 'up' ? 'good' : 'bad'
    }
  }

  const Icon =
    sign === 'up' ? ArrowUpIcon : sign === 'down' ? ArrowDownIcon : MinusIcon

  const diffText = countMode
    ? `${delta.diff > 0 ? '+' : ''}${delta.diff.toFixed(0)}`
    : formatSignedDuration(delta.diff, unit)
  const pctText = formatSignedPct(delta.pct)

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-1 text-xs font-medium tabular-nums',
        tone === 'good' && 'text-emerald-700 dark:text-emerald-400',
        tone === 'bad' && 'text-red-700 dark:text-red-400',
        tone === 'neutral' && 'text-muted-foreground',
      )}
    >
      <Icon aria-hidden className="size-3" />
      <span>{diffText}</span>
      {pctText && <span className="text-muted-foreground">({pctText})</span>}
    </div>
  )
}
