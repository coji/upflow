import {
  durationTicks,
  formatDuration,
  formatDurationTick,
  type DurationUnit,
} from '~/app/libs/format-duration'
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
import { SizeBadge } from '~/app/components/size-badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '~/app/components/ui/chart'
import {
  PR_SIZE_COLORS,
  getPRComplexity,
  prSizeDisplayLabel,
  type PRSizeLabel,
} from '~/app/libs/pr-classify'
import type { PRSizeAggregation, PRSizeRawRow } from '../+functions/aggregate'
import { PRDrillDownSheet } from './pr-drill-down-sheet'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

const countConfig = {
  count: {
    get label() {
      return m.rv_prs()
    },
    color: 'var(--color-stage-review)',
  },
} satisfies ChartConfig

const timeConfig = {
  medianDays: {
    get label() {
      return m.rv_median_review_time()
    },
    color: 'var(--color-stage-review)',
  },
} satisfies ChartConfig

/**
 * サイズ軸のラベル。狭い画面で recharts が目盛りを間引くと、XL の棒の下に
 * 次の「Unclassified」が来て読み違えるので、全部出して未分類は短く書く。
 */
const sizeAxisLabel = (size: string) =>
  size === 'Unclassified' ? m.rv_size_axis_unclassified() : size

export function PRSizeChart({
  data,
  rawData,
  unit,
}: {
  data: PRSizeAggregation
  rawData: PRSizeRawRow[]
  unit: DurationUnit
}) {
  const [selectedSize, setSelectedSize] = useState<PRSizeLabel | null>(null)
  const { countData, timeData, insight } = data

  if (countData.every((d) => d.count === 0)) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{m.rv_size_title_empty()}</CardTitle>
          <CardDescription>{m.rv_no_data()}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const selectedPRs = selectedSize
    ? rawData
        .filter((pr) => getPRComplexity(pr) === selectedSize)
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

  const yTicks = durationTicks(
    Math.max(...timeData.map((d) => d.medianDays)),
    unit,
  )

  const handleSizeClick = (size: PRSizeLabel) => {
    const count = countData.find((d) => d.size === size)?.count ?? 0
    if (count > 0) setSelectedSize(size)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.rv_size_title()}</CardTitle>
        <CardDescription>{m.rv_size_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-center text-sm font-medium">
              {m.rv_size_count_by_size()}
            </p>
            <ChartContainer
              config={countConfig}
              style={{ height: 250, width: '100%' }}
            >
              <BarChart data={countData} margin={{ top: 20 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="size"
                  interval={0}
                  tickFormatter={sizeAxisLabel}
                />
                <YAxis allowDecimals={false} />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      labelFormatter={(v) =>
                        prSizeDisplayLabel(v as PRSizeLabel)
                      }
                    />
                  }
                />
                <Bar isAnimationActive={false} dataKey="count" radius={4}>
                  {countData.map((entry) => (
                    <Cell
                      key={entry.size}
                      fill={PR_SIZE_COLORS[entry.size]}
                      className="cursor-pointer"
                      onClick={() => handleSizeClick(entry.size)}
                    />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    fill="var(--foreground)"
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          </div>

          <div className="min-w-0">
            <p className="mb-2 text-center text-sm font-medium">
              {m.rv_size_median_by_size()}
            </p>
            <ChartContainer
              config={timeConfig}
              style={{ height: 250, width: '100%' }}
            >
              <BarChart data={timeData} margin={{ top: 20 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="size"
                  interval={0}
                  tickFormatter={sizeAxisLabel}
                />
                <YAxis
                  ticks={yTicks}
                  domain={[0, yTicks.at(-1) ?? 0]}
                  tickFormatter={(v: number) => formatDurationTick(v, unit)}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      labelFormatter={(v) =>
                        prSizeDisplayLabel(v as PRSizeLabel)
                      }
                      formatter={(value) => formatDuration(Number(value), unit)}
                    />
                  }
                />
                <Bar isAnimationActive={false} dataKey="medianDays" radius={4}>
                  {timeData.map((entry) => (
                    <Cell
                      key={entry.size}
                      fill={PR_SIZE_COLORS[entry.size as PRSizeLabel]}
                      className="cursor-pointer"
                      onClick={() => handleSizeClick(entry.size as PRSizeLabel)}
                    />
                  ))}
                  <LabelList
                    dataKey="medianDays"
                    position="top"
                    fill="var(--foreground)"
                    formatter={(v) => formatDuration(Number(v), unit)}
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          </div>
        </div>

        {insight && (
          <p className="text-muted-foreground mt-4 text-center text-sm">
            {insight}
          </p>
        )}
      </CardContent>

      <PRDrillDownSheet
        open={selectedSize !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedSize(null)
        }}
        title={m.rv_drill_size_title({
          size: selectedSize ? prSizeDisplayLabel(selectedSize) : '',
        })}
        description={
          <>
            {m.rv_drill_size_description({
              count: selectedPRs.length,
            })}{' '}
            <SizeBadge complexity={selectedSize} />
          </>
        }
        prs={selectedPRs}
        unit={unit}
      />
    </Card>
  )
}
