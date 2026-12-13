import {
  formatDuration,
  formatSignedDuration,
  type DurationUnit,
} from '~/app/libs/format-duration'
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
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
  const noComparison = 'none' in comparison ? comparison.none : null
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const focusLabel = STAGE_LABEL[kpi.focusStage]
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      <KpiCard
        label={totalLabel}
        value={formatDuration(kpi.total, unit)}
        delta={kpi.totalDelta}
        unit={unit}
        deltaInversed
        comparisonLabel={comparisonLabel}
        noComparison={noComparison}
      />
      <KpiCard
        label={m.ct_kpi_prs()}
        value={kpi.prCount.toString()}
        delta={kpi.prCountDelta}
        unit={unit}
        countMode
        comparisonLabel={comparisonLabel}
        noComparison={noComparison}
      />
      <KpiCard
        label={
          mode === 'median'
            ? m.ct_kpi_focus_median({ stage: focusLabel })
            : m.ct_kpi_focus_average({ stage: focusLabel })
        }
        value={formatDuration(kpi.focus, unit)}
        delta={kpi.focusDelta}
        unit={unit}
        deltaInversed
        comparisonLabel={comparisonLabel}
        noComparison={noComparison}
      />
    </div>
  )
}

interface KpiCardProps {
  label: string
  value: string
  delta: CycleTimeDelta
  unit: DurationUnit
  deltaInversed?: boolean
  countMode?: boolean
  comparisonLabel: string | null
  noComparison: string | null
}

function KpiCard({
  label,
  value,
  delta,
  unit,
  deltaInversed,
  countMode,
  comparisonLabel,
  noComparison,
}: KpiCardProps) {
  return (
    <Card className="min-w-0 gap-2 py-3 sm:gap-6 sm:py-6">
      <CardHeader className="gap-1 px-3 sm:gap-2 sm:px-6">
        <CardDescription className="text-xs text-balance sm:text-sm">
          {label}
        </CardDescription>
        <CardTitle
          as="div"
          className="text-xl whitespace-nowrap tabular-nums sm:text-3xl"
        >
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 sm:px-6">
        {noComparison !== null || comparisonLabel === null ? (
          <div className="text-muted-foreground text-xs">{noComparison}</div>
        ) : (
          <>
            <div className="text-muted-foreground hidden text-xs sm:block">
              {m.ct_kpi_vs({ label: comparisonLabel })}
            </div>
            <DeltaBadge
              delta={delta}
              unit={unit}
              deltaInversed={deltaInversed}
              countMode={countMode}
            />
          </>
        )}
      </CardContent>
    </Card>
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
    return <div className="text-muted-foreground text-sm">—</div>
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
        'mt-1 flex flex-wrap items-center gap-x-1 text-sm font-medium tabular-nums',
        tone === 'good' && 'text-emerald-700 dark:text-emerald-400',
        tone === 'bad' && 'text-red-700 dark:text-red-400',
        tone === 'neutral' && 'text-muted-foreground',
      )}
    >
      <Icon className="size-4" />
      <span>{diffText}</span>
      {pctText && <span className="text-muted-foreground">({pctText})</span>}
    </div>
  )
}
