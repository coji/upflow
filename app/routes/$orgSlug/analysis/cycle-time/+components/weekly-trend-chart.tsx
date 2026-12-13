import {
  durationTicks,
  formatDuration,
  formatDurationTick,
  type DurationUnit,
} from '~/app/libs/format-duration'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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

const Y_AXIS_WIDTH = 44

const stageConfig = {
  coding: { label: STAGE_LABEL.coding, color: STAGE_COLOR_VAR.coding },
  pickup: { label: STAGE_LABEL.pickup, color: STAGE_COLOR_VAR.pickup },
  review: { label: STAGE_LABEL.review, color: STAGE_COLOR_VAR.review },
  deploy: { label: STAGE_LABEL.deploy, color: STAGE_COLOR_VAR.deploy },
} satisfies ChartConfig

interface WeeklyTrendChartProps {
  weeks: WeeklyTrendPoint[]
  mode: MetricMode
  basis: Basis
  unit: DurationUnit
  selectedWeek: string | null
  onSelectWeek: (weekStart: string | null) => void
}

/**
 * Stage durations per week on one duration axis, with the week's PR count in
 * its own small bar chart below (two scales never share one plot). Weeks
 * before the first PR are left out, and the week still running is drawn
 * lighter because its count is not final.
 */
export function WeeklyTrendChart({
  weeks: allWeeks,
  mode,
  basis,
  unit,
  selectedWeek,
  onSelectWeek,
}: WeeklyTrendChartProps) {
  const aggregate =
    mode === 'median' ? m.aggregate_median() : m.aggregate_average()
  const stages = BASIS_STAGES[basis]
  const copy = basisCopy(basis)
  const firstWithPrs = allWeeks.findIndex((w) => w.prCount > 0)

  if (firstWithPrs === -1) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.ct_trend_title()}</CardTitle>
          <CardDescription>{copy.emptyMessage}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const weeks = allWeeks.slice(firstWithPrs)
  const countConfig = {
    prCount: { label: copy.prCount, color: 'var(--color-stage-deploy)' },
  } satisfies ChartConfig
  const yTicks = durationTicks(
    Math.max(
      ...weeks.map((w) => stages.reduce((sum, s) => sum + (w[s] ?? 0), 0)),
    ),
    unit,
  )
  const maxCount = Math.max(...weeks.map((w) => w.prCount))

  const opacityOf = (w: WeeklyTrendPoint) =>
    (selectedWeek === null || selectedWeek === w.weekStart ? 1 : 0.3) *
    (w.inProgress ? 0.45 : 1)

  // recharts 3 removed activePayload from chart click state; resolve the
  // clicked week via the tooltip index into the data array instead.
  // The index arrives as a string ("3") in recharts 3, so parse it.
  const handleChartClick = (state: MouseHandlerDataParam) => {
    const index = Number(state?.activeTooltipIndex ?? Number.NaN)
    const payload = Number.isInteger(index) ? weeks[index] : undefined
    if (!payload) return
    onSelectWeek(payload.weekStart === selectedWeek ? null : payload.weekStart)
  }

  const weekTitle = (p: WeeklyTrendPoint | undefined) =>
    p
      ? `${m.ct_trend_tooltip_label({ week: p.weekLabel, count: p.prCount })}${p.inProgress ? ` · ${m.chart_week_in_progress()}` : ''}`
      : ''

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_trend_title()}</CardTitle>
        <CardDescription>
          {copy.trendDescription(aggregate)}{' '}
          {firstWithPrs > 0 &&
            m.chart_starts_at_first_data({ date: weeks[0].weekLabel })}{' '}
          {weeks.at(-1)?.inProgress && m.chart_last_week_in_progress()}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <ChartContainer
          config={stageConfig}
          className="aspect-auto h-60 w-full"
        >
          <BarChart
            data={weeks}
            onClick={handleChartClick}
            syncId="cycle-time-weekly"
            style={{ cursor: 'pointer' }}
          >
            <CartesianGrid vertical={false} />
            <XAxis dataKey="weekLabel" hide />
            <YAxis
              ticks={yTicks}
              domain={[0, yTicks.at(-1) ?? 0]}
              tickFormatter={(v: number) => formatDurationTick(v, unit)}
              width={Y_AXIS_WIDTH}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) =>
                    weekTitle(
                      payload?.[0]?.payload as WeeklyTrendPoint | undefined,
                    )
                  }
                  formatter={(value, name) => (
                    <div className="flex flex-1 justify-between gap-4">
                      <span className="text-muted-foreground">
                        {stageConfig[name as keyof typeof stageConfig]?.label ??
                          name}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDuration(
                          value == null ? null : Number(value),
                          unit,
                        )}
                      </span>
                    </div>
                  )}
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
                  <Cell key={w.weekStart} fillOpacity={opacityOf(w)} />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ChartContainer>
        <p className="text-muted-foreground text-xs">{copy.prCount}</p>
        <ChartContainer
          config={countConfig}
          className="aspect-auto h-24 w-full"
        >
          <BarChart
            data={weeks}
            onClick={handleChartClick}
            syncId="cycle-time-weekly"
            style={{ cursor: 'pointer' }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="weekLabel"
              tick={{ fontSize: 12 }}
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              ticks={[0, maxCount]}
              domain={[0, maxCount]}
              width={Y_AXIS_WIDTH}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  hideIndicator
                  labelFormatter={(_, payload) =>
                    weekTitle(
                      payload?.[0]?.payload as WeeklyTrendPoint | undefined,
                    )
                  }
                  formatter={() => null}
                />
              }
            />
            <Bar
              isAnimationActive={false}
              dataKey="prCount"
              fill="var(--color-prCount)"
              radius={[2, 2, 0, 0]}
            >
              {weeks.map((w) => (
                <Cell key={w.weekStart} fillOpacity={opacityOf(w)} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
