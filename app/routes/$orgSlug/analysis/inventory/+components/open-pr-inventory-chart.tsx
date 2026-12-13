import { useDurationBasis } from '~/app/hooks/use-duration-basis'
import { durationBasisLabel } from '~/app/libs/duration-basis'
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts'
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
import { useTimezone } from '~/app/hooks/use-timezone'
import { formatDate } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { getLocale } from '~/app/libs/locale'
import { AGE_THRESHOLDS } from '~/app/routes/$orgSlug/+components/pr-block'

import type {
  InventoryWeekPoint,
  OpenPRInventoryAggregation,
} from '../+functions/aggregate'
import { m } from '~/app/paraglide/messages'

const AGE_BUCKET_KEYS = [
  'daysUnder1',
  'days1to3',
  'days3to7',
  'days7to14',
  'days14to30',
  'days31Plus',
] as const

const chartConfig = Object.fromEntries(
  AGE_BUCKET_KEYS.map((key, i) => [
    key,
    { label: AGE_THRESHOLDS[i].label, theme: AGE_THRESHOLDS[i].chart },
  ]),
) satisfies ChartConfig

export function OpenPRInventoryChart({
  data,
}: {
  data: OpenPRInventoryAggregation
}) {
  const timezone = useTimezone()
  const durationBasis = useDurationBasis()
  const firstOpen = data.weeks.findIndex((w) => w.total > 0)

  if (firstOpen === -1) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.inv_chart_title()}</CardTitle>
          <CardDescription>{m.inv_chart_none()}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  // Weeks before the first open PR would only stretch the axis.
  const weeks = data.weeks.slice(firstOpen)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.inv_chart_title()}</CardTitle>
        <CardDescription className="max-w-prose">
          {m.inv_chart_description()}{' '}
          {m.inv_age_basis({ basis: durationBasisLabel(durationBasis) })}{' '}
          {firstOpen > 0 && m.inv_chart_starts({ date: weeks[0].weekLabel })}{' '}
          {weeks.at(-1)?.inProgress && m.chart_last_week_in_progress()}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          style={{ height: 320, width: '100%' }}
        >
          <BarChart data={weeks}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="weekLabel" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    const point = payload?.[0]?.payload as
                      | InventoryWeekPoint
                      | undefined
                    if (!point) return ''
                    const date = formatDate(
                      dayjs.utc(point.snapshotAt).tz(timezone),
                      'monthDay',
                      getLocale(),
                    )
                    return point.inProgress
                      ? m.inv_week_now({ date })
                      : m.inv_week_ending({ date })
                  }}
                />
              }
            />
            <ChartLegend
              itemSorter={null}
              content={<ChartLegendContent className="flex-wrap" />}
            />
            {AGE_BUCKET_KEYS.map((key) => (
              <Bar
                isAnimationActive={false}
                key={key}
                dataKey={key}
                stackId="inventory"
                fill={`var(--color-${key})`}
              >
                {weeks.map((w) => (
                  <Cell
                    key={w.snapshotAt}
                    fillOpacity={w.inProgress ? 0.45 : 1}
                  />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
