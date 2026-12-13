import {
  formatDuration,
  formatSignedDuration,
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
  /**
   * 比べる相手の説明 (例: その前の 3 か月)。比べられないときは
   * `{ none: 理由 }` (週やリリースで絞り込み中 / 前期間に PR が無い)
   */
  comparison: { label: string } | { none: string }
}

export function KpiCards({ kpi, mode, comparison }: KpiCardsProps) {
  const comparisonLabel = 'label' in comparison ? comparison.label : null
  const noComparison = 'none' in comparison ? comparison.none : null
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const focusLabel = STAGE_LABEL[kpi.focusStage]
  return (
    // Three across even on a phone (a compact strip), like the Throughput stat cards
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      <KpiCard
        label={totalLabel}
        value={formatDuration(kpi.total)}
        delta={kpi.totalDelta}
        deltaInversed
        comparisonLabel={comparisonLabel}
        noComparison={noComparison}
      />
      <KpiCard
        label={m.ct_kpi_prs()}
        value={kpi.prCount.toString()}
        delta={kpi.prCountDelta}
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
        value={formatDuration(kpi.focus)}
        delta={kpi.focusDelta}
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
  deltaInversed?: boolean
  countMode?: boolean
  comparisonLabel: string | null
  noComparison: string | null
}

function KpiCard({
  label,
  value,
  delta,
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
            {/* The "compared with" sentence is long; on a phone the arrow and value carry it */}
            <div className="text-muted-foreground hidden text-xs sm:block">
              {m.ct_kpi_vs({ label: comparisonLabel })}
            </div>
            <DeltaBadge
              delta={delta}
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
  deltaInversed,
  countMode,
}: {
  delta: CycleTimeDelta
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
    : formatSignedDuration(delta.diff)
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
