import {
  durationTicks,
  formatDuration,
  formatDurationTick,
  type DurationUnit,
} from '~/app/libs/format-duration'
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
import { STAGE_COLOR_VAR, STAGE_LABEL, basisCopy } from './stage-config'
import { m } from '~/app/paraglide/messages'

function buildChartConfig(basis: Basis) {
  return {
    coding: { label: STAGE_LABEL.coding, color: STAGE_COLOR_VAR.coding },
    pickup: { label: STAGE_LABEL.pickup, color: STAGE_COLOR_VAR.pickup },
    review: { label: STAGE_LABEL.review, color: STAGE_COLOR_VAR.review },
    deploy: { label: STAGE_LABEL.deploy, color: STAGE_COLOR_VAR.deploy },
    prCount: {
      label: basisCopy(basis).prCount,
      color: 'var(--color-foreground)',
    },
  } satisfies ChartConfig
}

interface WeeklyTrendChartProps {
  weeks: WeeklyTrendPoint[]
  mode: MetricMode
  basis: Basis
  unit: DurationUnit
  selectedWeek: string | null
  onSelectWeek: (weekStart: string | null) => void
}

export function WeeklyTrendChart({
  weeks,
  mode,
  basis,
  unit,
  selectedWeek,
  onSelectWeek,
}: WeeklyTrendChartProps) {
  const aggregate =
    mode === 'median' ? m.aggregate_median() : m.aggregate_average()
  const chartConfig = buildChartConfig(basis)
  const stages = BASIS_STAGES[basis]
  const copy = basisCopy(basis)

  if (weeks.length === 0 || weeks.every((w) => w.prCount === 0)) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.ct_trend_title()}</CardTitle>
          <CardDescription>{copy.emptyMessage}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const yTicks = durationTicks(
    Math.max(
      ...weeks.map((w) => stages.reduce((sum, s) => sum + (w[s] ?? 0), 0)),
    ),
    unit,
  )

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
        <CardTitle>{m.ct_trend_title()}</CardTitle>
        <CardDescription>{copy.trendDescription(aggregate)}</CardDescription>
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
              ticks={yTicks}
              domain={[0, yTicks.at(-1) ?? 0]}
              tickFormatter={(v: number) => formatDurationTick(v, unit)}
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
                    return m.ct_trend_tooltip_label({
                      week: p.weekLabel,
                      count: p.prCount,
                    })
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
                        : formatDuration(numeric, unit)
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
                isAnimationActive={false}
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
              isAnimationActive={false}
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
