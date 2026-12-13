import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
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
import type { QueueTrendAggregation } from '../+functions/aggregate'
import { m } from '~/app/paraglide/messages'

const chartConfig = {
  maxQueue: {
    get label() {
      return m.rv_max()
    },
    color: 'var(--color-stage-review)',
  },
  medianQueue: {
    get label() {
      return m.rv_median()
    },
    color: 'var(--color-stage-coding)',
  },
} satisfies ChartConfig

export function QueueTrendChart({ data }: { data: QueueTrendAggregation }) {
  const { weeks, insight } = data

  if (weeks.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.rv_queue_title()}</CardTitle>
          <CardDescription>{m.rv_queue_none()}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.rv_queue_title()}</CardTitle>
        <CardDescription>{m.rv_queue_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          style={{ height: 300, width: '100%' }}
        >
          <LineChart data={weeks}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="weekLabel" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line
              isAnimationActive={false}
              type="linear"
              dataKey="maxQueue"
              stroke="var(--color-maxQueue)"
              strokeWidth={2}
              strokeDasharray="4 3"
              dot={{ r: 3 }}
            />
            <Line
              isAnimationActive={false}
              type="linear"
              dataKey="medianQueue"
              stroke="var(--color-medianQueue)"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ChartContainer>
        {insight && (
          <p className="text-muted-foreground mt-2 text-center text-sm">
            {insight}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
