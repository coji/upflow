import { formatDate } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { formatDuration, type DurationUnit } from '~/app/libs/format-duration'
import { getLocale } from '~/app/libs/locale'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { heatBackground } from '~/app/libs/heat-background'
import {
  BASIS_STAGES,
  type CycleStage,
  type MetricMode,
  type ReleaseDayRow,
  type StageSummary,
} from '../+functions/aggregate'
import { CompositionBar } from './composition-bar'
import { STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'
import { m } from '~/app/paraglide/messages'

const RELEASE_STAGES = BASIS_STAGES.release

const releaseComposition = (stages: ReleaseDayRow['stages']) => {
  const values = RELEASE_STAGES.map((stage) => stages[stage] ?? 0)
  const sum = values.reduce((acc, v) => acc + v, 0)
  return RELEASE_STAGES.map((stage, i) => ({
    stage,
    ratio: sum > 0 ? values[i] / sum : 0,
  }))
}

interface ReleaseTableProps {
  days: ReleaseDayRow[]
  totals: StageSummary
  mode: MetricMode
  unit: DurationUnit
  selectedDate: string | null
  onSelectDate: (date: string | null) => void
}

export function ReleaseTable({
  days,
  totals,
  mode,
  unit,
  selectedDate,
  onSelectDate,
}: ReleaseTableProps) {
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const stageMax = Object.fromEntries(
    RELEASE_STAGES.map((stage) => [
      stage,
      Math.max(0, ...days.map((d) => d.stages[stage] ?? 0)),
    ]),
  ) as Record<CycleStage, number>

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_by_release_title()}</CardTitle>
        <CardDescription>{m.ct_by_release_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        {days.length === 0 ? (
          <p className="text-muted-foreground text-sm">{m.ct_none_release()}</p>
        ) : (
          <>
            {/* スマホでは 7 列が収まらず、肝心のステージが画面外に出るので縦に積む */}
            <ul className="max-h-[480px] divide-y overflow-auto sm:hidden">
              {days.map((day) => {
                const selected = day.date === selectedDate
                return (
                  <li
                    key={day.date}
                    data-state={selected ? 'selected' : undefined}
                    className="space-y-2 py-3 first:pt-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onSelectDate(selected ? null : day.date)}
                        className="-my-1 py-1 text-sm font-medium tabular-nums hover:underline focus-visible:underline aria-pressed:underline"
                      >
                        {formatDate(dayjs(day.date), 'monthDay', getLocale())}
                      </button>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {m.ct_prs()} {day.prCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatDuration(day.total, unit)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <CompositionBar
                          composition={releaseComposition(day.stages)}
                        />
                      </div>
                    </div>
                    <dl className="text-muted-foreground flex flex-wrap gap-x-3 text-xs tabular-nums">
                      {RELEASE_STAGES.map((stage) => (
                        <div key={stage} className="flex gap-1">
                          <dt>{STAGE_LABEL[stage]}</dt>
                          <dd className="text-foreground">
                            {formatDuration(day.stages[stage], unit)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                )
              })}
              <li className="space-y-1 py-3 text-sm">
                <div className="flex items-center justify-between gap-2 font-medium">
                  <span>{m.ct_all_releases()}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {m.ct_prs()} {totals.prCount}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 tabular-nums">
                  <span className="font-semibold">
                    {totalLabel} {formatDuration(totals.total, unit)}
                  </span>
                </div>
              </li>
            </ul>
            <div className="hidden max-h-[480px] overflow-auto sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{m.ct_release_date()}</TableHead>
                    <TableHead className="text-right">{m.ct_prs()}</TableHead>
                    {RELEASE_STAGES.map((stage) => (
                      <TableHead key={stage} className="text-right">
                        {STAGE_LABEL[stage]}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">{totalLabel}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {days.map((day) => {
                    const selected = day.date === selectedDate
                    return (
                      <TableRow
                        key={day.date}
                        data-state={selected ? 'selected' : undefined}
                      >
                        <TableCell className="font-medium tabular-nums">
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              onSelectDate(selected ? null : day.date)
                            }
                            className="-my-1 py-1 hover:underline focus-visible:underline"
                          >
                            {formatDate(
                              dayjs(day.date),
                              'monthDay',
                              getLocale(),
                            )}
                          </button>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {day.prCount}
                        </TableCell>
                        {RELEASE_STAGES.map((stage) => (
                          <TableCell
                            key={stage}
                            className="text-right tabular-nums"
                            style={{
                              backgroundColor: heatBackground(
                                STAGE_COLOR_VAR[stage],
                                day.stages[stage],
                                stageMax[stage],
                              ),
                            }}
                          >
                            {formatDuration(day.stages[stage], unit)}
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatDuration(day.total, unit)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-medium">
                      {m.ct_all_releases()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {totals.prCount}
                    </TableCell>
                    {RELEASE_STAGES.map((stage) => (
                      <TableCell
                        key={stage}
                        className="text-right tabular-nums"
                      >
                        {formatDuration(totals.stages[stage], unit)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatDuration(totals.total, unit)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
