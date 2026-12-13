import { formatDurationFromHours } from '~/app/libs/format-duration'
import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '~/app/components/ui/chart'
import { getPRComplexity } from '~/app/libs/pr-classify'
import type { WipAggregation, WipRawRow } from '../+functions/aggregate'
import { PRDrillDownSheet } from './pr-drill-down-sheet'
import { m } from '~/app/paraglide/messages'

type WipLabeledRow = WipRawRow & { wipLabel: string }

const chartConfig = {
  medianHours: {
    get label() {
      return m.rv_median_review_hours()
    },
    color: 'var(--color-stage-review)',
  },
} satisfies ChartConfig

/** Neutral and darker as WIP grows; only the over-limit bucket turns red */
function getBarColor(label: string): string {
  if (label === 'WIP 0-1') return 'var(--color-stage-deploy)'
  if (label === 'WIP 2') return 'var(--color-stage-review)'
  if (label === 'WIP 3') return 'var(--color-stage-pickup)'
  return 'var(--color-destructive)'
}

export function WipCycleChart({
  data,
  rawData,
}: {
  data: WipAggregation
  rawData: WipLabeledRow[]
}) {
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)
  const { groups, insight } = data

  if (groups.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.rv_wip_title()}</CardTitle>
          <CardDescription>{m.rv_no_data()}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const selectedPRs = selectedLabel
    ? rawData
        .filter((pr) => pr.wipLabel === selectedLabel)
        .map((pr) => ({
          number: pr.number,
          title: pr.title,
          url: pr.url,
          repo: pr.repo,
          author: pr.author,
          authorDisplayName: pr.authorDisplayName,
          reviewTime: pr.reviewTime,
          size: getPRComplexity(pr),
          complexityReason: pr.complexityReason,
          riskAreas: pr.riskAreas,
        }))
    : []

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.rv_wip_title()}</CardTitle>
        <CardDescription>{m.rv_wip_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          style={{ height: 300, width: '100%' }}
        >
          <BarChart data={groups}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" />
            <YAxis tickFormatter={(v: number) => formatDurationFromHours(v)} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value) =>
                    formatDurationFromHours(value as number)
                  }
                />
              }
            />
            <Bar isAnimationActive={false} dataKey="medianHours" radius={4}>
              {groups.map((entry) => (
                <Cell
                  key={entry.label}
                  fill={getBarColor(entry.label)}
                  className="cursor-pointer"
                  onClick={() => setSelectedLabel(entry.label)}
                />
              ))}
              <LabelList
                dataKey="medianHours"
                position="top"
                formatter={(v) => formatDurationFromHours(Number(v))}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
        <div className="text-muted-foreground mt-1 flex justify-around text-xs">
          {groups.map((g) => (
            <span key={g.label}>n={g.count}</span>
          ))}
        </div>
        {insight && (
          <p className="text-muted-foreground mt-2 text-center text-sm">
            {insight}
          </p>
        )}
      </CardContent>

      <PRDrillDownSheet
        open={selectedLabel !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedLabel(null)
        }}
        title={m.rv_drill_wip_title({ label: selectedLabel ?? '' })}
        description={m.rv_drill_wip_description({
          count: selectedPRs.length,
          label: selectedLabel ?? '',
        })}
        prs={selectedPRs}
      />
    </Card>
  )
}
