import { formatDuration } from '~/app/libs/format-duration'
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
import { STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'

const RELEASE_STAGES = BASIS_STAGES.release

interface ReleaseTableProps {
  days: ReleaseDayRow[]
  totals: StageSummary
  mode: MetricMode
  selectedDate: string | null
  onSelectDate: (date: string | null) => void
}

export function ReleaseTable({
  days,
  totals,
  mode,
  selectedDate,
  onSelectDate,
}: ReleaseTableProps) {
  const totalLabel = mode === 'median' ? 'Median Total' : 'Avg Total'
  const stageMax = Object.fromEntries(
    RELEASE_STAGES.map((stage) => [
      stage,
      Math.max(0, ...days.map((d) => d.stages[stage] ?? 0)),
    ]),
  ) as Record<CycleStage, number>

  return (
    <Card>
      <CardHeader>
        <CardTitle>By Release</CardTitle>
        <CardDescription>
          Cycle time of the PRs shipped on each release date, newest first.
          Darker cells mark the slower releases in each stage. Click a date to
          filter every panel.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {days.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No released pull requests match.
          </p>
        ) : (
          <div className="max-h-[480px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Release date</TableHead>
                  <TableHead className="text-right">PRs</TableHead>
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
                          className="hover:underline focus-visible:underline focus-visible:outline-none"
                        >
                          {day.date}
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
                          {formatDuration(day.stages[stage])}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatDuration(day.total)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="font-medium">All releases</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {totals.prCount}
                  </TableCell>
                  {RELEASE_STAGES.map((stage) => (
                    <TableCell key={stage} className="text-right tabular-nums">
                      {formatDuration(totals.stages[stage])}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatDuration(totals.total)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
