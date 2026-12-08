import { formatDuration, formatDurationTick } from '~/app/libs/format-duration'
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  type MouseHandlerDataParam,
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
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '~/app/components/ui/chart'
import {
  BASIS_STAGES,
  type Basis,
  type MetricMode,
  type WeeklyTrendPoint,
} from '../+functions/aggregate'
import { BASIS_COPY, STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'

function buildChartConfig(basis: Basis) {
  return {
    coding: { label: STAGE_LABEL.coding, color: STAGE_COLOR_VAR.coding },
    pickup: { label: STAGE_LABEL.pickup, color: STAGE_COLOR_VAR.pickup },
    review: { label: STAGE_LABEL.review, color: STAGE_COLOR_VAR.review },
    deploy: { label: STAGE_LABEL.deploy, color: STAGE_COLOR_VAR.deploy },
    prCount: {
      label: `PRs ${BASIS_COPY[basis].eventPast.toLowerCase()}`,
      color: 'var(--color-foreground)',
    },
  } satisfies ChartConfig
}

interface WeeklyTrendChartProps {
  weeks: WeeklyTrendPoint[]
  mode: MetricMode
  basis: Basis
  selectedWeek: string | null
  onSelectWeek: (weekStart: string | null) => void
}

export function WeeklyTrendChart({
  weeks,
  mode,
  basis,
  selectedWeek,
  onSelectWeek,
}: WeeklyTrendChartProps) {
  const titleSuffix = mode === 'median' ? 'median' : 'average'
  const chartConfig = buildChartConfig(basis)
  const stages = BASIS_STAGES[basis]
  const eventPast = BASIS_COPY[basis].eventPast.toLowerCase()

  if (weeks.length === 0 || weeks.every((w) => w.prCount === 0)) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Weekly Cycle Time Trend</CardTitle>
          <CardDescription>{BASIS_COPY[basis].none}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  // recharts 3 removed activePayload from chart click state; resolve the
  // clicked week via the tooltip index into the data array instead.
  // The index arrives as a string ("3") in recharts 3, so parse it.
  const handleChartClick = (state: MouseHandlerDataParam) => {
    const index = Number(state?.activeTooltipIndex ?? Number.NaN)
    const payload = Number.isInteger(index) ? weeks[index] : undefined
    if (!payload) return
    onSelectWeek(payload.weekStart === selectedWeek ? null : payload.weekStart)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Weekly Cycle Time Trend</CardTitle>
        <CardDescription>
          Stacked stage breakdown ({titleSuffix} days), by week {eventPast}. The
          line shows the PR count (right axis). Click a week to filter every
          panel.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          style={{ height: 320, width: '100%' }}
        >
          <ComposedChart
            data={weeks}
            onClick={handleChartClick}
            style={{ cursor: 'pointer' }}
          >
            <CartesianGrid vertical={false} yAxisId="left" />
            <XAxis
              dataKey="weekLabel"
              tick={{ fontSize: 12 }}
              minTickGap={16}
            />
            <YAxis
              yAxisId="left"
              tickFormatter={formatDurationTick}
              width={40}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              allowDecimals={false}
              tickFormatter={(v: number) => `${v}`}
              width={32}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    if (!payload?.length) return ''
                    const p = payload[0]?.payload as
                      | WeeklyTrendPoint
                      | undefined
                    if (!p) return ''
                    return `${p.weekLabel} · ${p.prCount} PR${p.prCount === 1 ? '' : 's'}`
                  }}
                  formatter={(value, name) => {
                    const numeric =
                      typeof value === 'number' ? value : Number(value)
                    const label =
                      typeof name === 'string'
                        ? (chartConfig[name as keyof typeof chartConfig]
                            ?.label ?? name)
                        : name
                    const formatted = !Number.isFinite(numeric)
                      ? '—'
                      : name === 'prCount'
                        ? `${numeric}`
                        : formatDuration(numeric)
                    return (
                      <div className="flex flex-1 justify-between gap-4">
                        <span className="text-muted-foreground">{label}</span>
                        <span className="font-mono tabular-nums">
                          {formatted}
                        </span>
                      </div>
                    )
                  }}
                />
              }
            />
            <ChartLegend
              itemSorter={null}
              content={<ChartLegendContent className="flex-wrap" />}
            />
            {stages.map((stage, i) => (
              <Bar
                key={stage}
                yAxisId="left"
                dataKey={stage}
                stackId="cycle"
                fill={`var(--color-${stage})`}
                radius={
                  i === stages.length - 1
                    ? ([4, 4, 0, 0] as [number, number, number, number])
                    : undefined
                }
              >
                {weeks.map((w) => (
                  <Cell
                    key={w.weekStart}
                    fillOpacity={
                      selectedWeek === null || selectedWeek === w.weekStart
                        ? 1
                        : 0.3
                    }
                  />
                ))}
              </Bar>
            ))}
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="prCount"
              stroke="var(--color-prCount)"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          </ComposedChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
