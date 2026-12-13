import {
  formatDuration,
  formatSignedDuration,
  type DurationUnit,
} from '~/app/libs/format-duration'
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from 'lucide-react'
import { AuthorBadge } from '~/app/components/author-badge'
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
import {
  BASIS_STAGES,
  type AuthorRow,
  type Basis,
  type CycleStage,
  type CycleTimeDelta,
  type MetricMode,
  type StageSummary,
} from '../+functions/aggregate'
import { CompositionBar } from './composition-bar'
import {
  STAGE_COLOR_VAR,
  STAGE_LABEL,
  basisCopy,
  formatSignedPct,
} from './stage-config'
import { m } from '~/app/paraglide/messages'

interface ByAuthorTableProps {
  rows: AuthorRow[]
  totals: StageSummary
  mode: MetricMode
  basis: Basis
  unit: DurationUnit
  selectedAuthor: string | null
  onSelectAuthor: (author: string | null) => void
}

export function ByAuthorTable({
  rows,
  totals,
  mode,
  basis,
  unit,
  selectedAuthor,
  onSelectAuthor,
}: ByAuthorTableProps) {
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const stages = BASIS_STAGES[basis]
  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_by_author_title()}</CardTitle>
        <CardDescription>{m.ct_by_author_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {basisCopy(basis).emptyMessage}
          </p>
        ) : (
          <>
            <ul className="divide-y sm:hidden">
              {rows.map((row) => {
                const selected = row.author === selectedAuthor
                return (
                  <li
                    key={row.author}
                    data-state={selected ? 'selected' : undefined}
                    className="space-y-2 py-3 first:pt-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          onSelectAuthor(selected ? null : row.author)
                        }
                        className="text-sm font-medium hover:underline focus-visible:underline aria-pressed:underline"
                      >
                        <AuthorBadge
                          login={row.author}
                          displayName={row.displayName}
                        />
                      </button>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {m.ct_prs()} {row.prCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatDuration(row.total, unit)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <CompositionBar composition={row.composition} />
                      </div>
                    </div>
                    <dl className="text-muted-foreground flex flex-wrap gap-x-3 text-xs tabular-nums">
                      {stages.map((stage) => (
                        <div key={stage} className="flex gap-1">
                          <dt>{STAGE_LABEL[stage]}</dt>
                          <dd className="text-foreground">
                            <StageValue
                              value={row.stages[stage]}
                              unit={unit}
                              driver={row.mainDriver === stage}
                              stage={stage}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                )
              })}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{m.ct_author()}</TableHead>
                    <TableHead className="text-right">{m.ct_prs()}</TableHead>
                    <TableHead className="min-w-[160px]">
                      {m.ct_composition()}
                    </TableHead>
                    {stages.map((stage) => (
                      <TableHead key={stage} className="text-right">
                        {STAGE_LABEL[stage]}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">{totalLabel}</TableHead>
                    <TableHead className="text-right">
                      {m.ct_review_p75()}
                    </TableHead>
                    <TableHead className="text-right">
                      {m.ct_vs_prev()}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const selected = row.author === selectedAuthor
                    return (
                      <TableRow
                        key={row.author}
                        data-state={selected ? 'selected' : undefined}
                      >
                        <TableCell className="font-medium">
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              onSelectAuthor(selected ? null : row.author)
                            }
                            className="hover:underline focus-visible:underline"
                          >
                            <AuthorBadge
                              login={row.author}
                              displayName={row.displayName}
                            />
                          </button>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.prCount}
                        </TableCell>
                        <TableCell>
                          <CompositionBar composition={row.composition} />
                        </TableCell>
                        {stages.map((stage) => (
                          <TableCell
                            key={stage}
                            className="text-right tabular-nums"
                          >
                            <StageValue
                              value={row.stages[stage]}
                              unit={unit}
                              driver={row.mainDriver === stage}
                              stage={stage}
                            />
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatDuration(row.total, unit)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatDuration(row.reviewP75, unit)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaText delta={row.changeVsPrev} unit={unit} />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-medium">
                      {m.ct_all_authors()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {totals.prCount}
                    </TableCell>
                    <TableCell />
                    {stages.map((stage) => (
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
                    <TableCell colSpan={2} />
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

/**
 * A stage's time in an author row. The stage that takes the longest for that
 * author is drawn bold with its stage swatch, in place of a separate column
 * that would repeat the same stage on most rows.
 */
function StageValue({
  value,
  unit,
  stage,
  driver,
}: {
  value: number | null
  unit: DurationUnit
  stage: CycleStage
  driver: boolean
}) {
  if (!driver) return <>{formatDuration(value, unit)}</>
  return (
    <span className="inline-flex items-center gap-1 font-semibold">
      <span
        aria-hidden
        className="size-2 rounded-[2px]"
        style={{ backgroundColor: STAGE_COLOR_VAR[stage] }}
      />
      {formatDuration(value, unit)}
      <span className="sr-only">{m.ct_main_driver_sr()}</span>
    </span>
  )
}

function DeltaText({
  delta,
  unit,
}: {
  delta: CycleTimeDelta
  unit: DurationUnit
}) {
  if (delta.diff === null) {
    return <span className="text-muted-foreground text-sm">—</span>
  }
  const sign = delta.diff > 0 ? 'up' : delta.diff < 0 ? 'down' : 'flat'
  const Icon =
    sign === 'up' ? ArrowUpIcon : sign === 'down' ? ArrowDownIcon : MinusIcon
  return (
    <span className="text-muted-foreground inline-flex items-center justify-end gap-1 text-xs font-medium tabular-nums">
      <Icon className="size-3" />
      <span>{formatSignedDuration(delta.diff, unit)}</span>
      {delta.pct !== null && (
        <span className="text-muted-foreground">
          ({formatSignedPct(delta.pct)})
        </span>
      )}
    </span>
  )
}
