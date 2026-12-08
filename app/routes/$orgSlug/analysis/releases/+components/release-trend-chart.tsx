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
  RELEASE_STAGES,
  type MetricMode,
  type ReleaseDayRow,
} from '../+functions/aggregate'
import { RELEASE_STAGE_COLOR_VAR, RELEASE_STAGE_LABEL } from './stage-config'

const chartConfig = {
  coding: {
    label: RELEASE_STAGE_LABEL.coding,
    color: RELEASE_STAGE_COLOR_VAR.coding,
  },
  pickup: {
    label: RELEASE_STAGE_LABEL.pickup,
    color: RELEASE_STAGE_COLOR_VAR.pickup,
  },
  review: {
    label: RELEASE_STAGE_LABEL.review,
    color: RELEASE_STAGE_COLOR_VAR.review,
  },
  deploy: {
    label: RELEASE_STAGE_LABEL.deploy,
    color: RELEASE_STAGE_COLOR_VAR.deploy,
  },
  prCount: { label: 'PRs released', color: 'var(--color-foreground)' },
} satisfies ChartConfig

interface ChartPoint {
  date: string
  label: string
  prCount: number
  coding: number
  pickup: number
  review: number
  deploy: number
}

interface ReleaseTrendChartProps {
  /** 新しい日付が先の並び (表と同じ) */
  days: ReleaseDayRow[]
  mode: MetricMode
  selectedDate: string | null
  onSelectDate: (date: string | null) => void
}

export function ReleaseTrendChart({
  days,
  mode,
  selectedDate,
  onSelectDate,
}: ReleaseTrendChartProps) {
  if (days.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Releases</CardTitle>
          <CardDescription>No releases in this period.</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const points: ChartPoint[] = [...days].reverse().map((d) => ({
    date: d.date,
    label: d.date.slice(5).replace('-', '/'),
    prCount: d.prCount,
    coding: d.stages.coding ?? 0,
    pickup: d.stages.pickup ?? 0,
    review: d.stages.review ?? 0,
    deploy: d.stages.deploy ?? 0,
  }))

  // recharts 3 はクリック時の activePayload を持たないので、tooltip の index から引く
  const handleClick = (state: MouseHandlerDataParam) => {
    const index = state?.activeTooltipIndex
    const point = typeof index === 'number' ? points[index] : undefined
    if (!point) return
    onSelectDate(point.date === selectedDate ? null : point.date)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Releases</CardTitle>
        <CardDescription>
          Stacked stage breakdown per release date ({mode} days, first commit →
          release). The line shows released PR count (right axis). Click a
          release to list its PRs.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          style={{ height: 320, width: '100%' }}
        >
          <ComposedChart
            data={points}
            onClick={handleClick}
            style={{ cursor: 'pointer' }}
          >
            <CartesianGrid vertical={false} yAxisId="left" />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} minTickGap={16} />
            <YAxis
              yAxisId="left"
              tickFormatter={formatDurationTick}
              width={40}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              allowDecimals={false}
              width={32}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload as ChartPoint | undefined
                    if (!p) return ''
                    return `${p.date} · ${p.prCount} PR${p.prCount === 1 ? '' : 's'}`
                  }}
                  formatter={(value, name) => {
                    const numeric =
                      typeof value === 'number' ? value : Number(value)
                    const label =
                      typeof name === 'string'
                        ? (chartConfig[name as keyof typeof chartConfig]
                            ?.label ?? name)
                        : name
                    return (
                      <div className="flex flex-1 justify-between gap-4">
                        <span className="text-muted-foreground">{label}</span>
                        <span className="font-mono tabular-nums">
                          {name === 'prCount'
                            ? numeric
                            : formatDuration(numeric)}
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
            {RELEASE_STAGES.map((stage, i) => (
              <Bar
                key={stage}
                yAxisId="left"
                dataKey={stage}
                stackId="release"
                fill={`var(--color-${stage})`}
                radius={
                  i === RELEASE_STAGES.length - 1
                    ? ([4, 4, 0, 0] as [number, number, number, number])
                    : undefined
                }
              >
                {points.map((p) => (
                  <Cell
                    key={p.date}
                    fillOpacity={
                      selectedDate === null || selectedDate === p.date ? 1 : 0.3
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
