import { useDurationBasis } from '~/app/hooks/use-duration-basis'
import { durationBasisLabel } from '~/app/libs/duration-basis'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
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

import type { OpenPRInventoryAggregation } from '../+functions/aggregate'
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
  const { weeks } = data

  const hasAnyTotal = weeks.some((w) => w.total > 0)

  if (weeks.length === 0 || !hasAnyTotal) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.inv_chart_title()}</CardTitle>
          <CardDescription>{m.inv_chart_none()}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.inv_chart_title()}</CardTitle>
        <CardDescription>
          {m.inv_chart_description()}{' '}
          {m.inv_age_basis({ basis: durationBasisLabel(durationBasis) })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          style={{ height: 320, width: '100%' }}
        >
          <AreaChart data={weeks}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="weekLabel" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    const snapshotAt = payload?.[0]?.payload?.snapshotAt as
                      | string
                      | undefined
                    return snapshotAt
                      ? m.inv_week_ending({
                          date: formatDate(
                            dayjs.utc(snapshotAt).tz(timezone),
                            'monthDay',
                            getLocale(),
                          ),
                        })
                      : ''
                  }}
                />
              }
            />
            <ChartLegend
              itemSorter={null}
              content={<ChartLegendContent className="flex-wrap" />}
            />
            {Object.keys(chartConfig).map((key) => (
              <Area
                isAnimationActive={false}
                key={key}
                type="linear"
                dataKey={key}
                stackId="inventory"
                fill={`var(--color-${key})`}
                stroke={`var(--color-${key})`}
              />
            ))}
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
