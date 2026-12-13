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
  /** 比べる相手の説明。null なら前期間と比べられない絞り込み中 */
  comparisonLabel: string | null
}

export function KpiCards({ kpi, mode, comparisonLabel }: KpiCardsProps) {
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const focusLabel = STAGE_LABEL[kpi.focusStage]
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <KpiCard
        label={totalLabel}
        value={formatDuration(kpi.total)}
        delta={kpi.totalDelta}
        deltaInversed
        comparisonLabel={comparisonLabel}
      />
      <KpiCard
        label={m.ct_kpi_prs()}
        value={kpi.prCount.toString()}
        delta={kpi.prCountDelta}
        countMode
        comparisonLabel={comparisonLabel}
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
}

function KpiCard({
  label,
  value,
  delta,
  deltaInversed,
  countMode,
  comparisonLabel,
}: KpiCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle as="div" className="text-3xl tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {comparisonLabel === null ? (
          <div className="text-muted-foreground text-xs">
            {m.ct_kpi_no_comparison()}
          </div>
        ) : (
          <>
            <div className="text-muted-foreground text-xs">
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
        'mt-1 flex items-center gap-1 text-sm font-medium tabular-nums',
        tone === 'good' && 'text-emerald-600 dark:text-emerald-400',
        tone === 'bad' && 'text-rose-600 dark:text-rose-400',
        tone === 'neutral' && 'text-muted-foreground',
      )}
    >
      <Icon className="size-4" />
      <span>{diffText}</span>
      {pctText && <span className="text-muted-foreground">({pctText})</span>}
    </div>
  )
}
