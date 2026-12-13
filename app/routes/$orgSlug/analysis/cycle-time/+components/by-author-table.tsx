import {
  durationScaleFor,
  formatDuration,
  formatDurationScaled,
  formatSignedDuration,
  type DurationScale,
} from '~/app/libs/format-duration'
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from 'lucide-react'
import { AuthorBadge } from '~/app/components/author-badge'
import { Badge } from '~/app/components/ui/badge'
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
  /** 選択中の作成者の login。null なら未選択 */
  selectedAuthor: string | null
  onSelectAuthor: (author: string | null) => void
}

export function ByAuthorTable({
  rows,
  totals,
  mode,
  basis,
  selectedAuthor,
  onSelectAuthor,
}: ByAuthorTableProps) {
  const totalLabel = mode === 'median' ? m.ct_median_total() : m.ct_avg_total()
  const stages = BASIS_STAGES[basis]
  // One unit per column, so hours and days never mix within a column
  const scale = {
    ...Object.fromEntries(
      stages.map((stage) => [
        stage,
        durationScaleFor([
          ...rows.map((r) => r.stages[stage]),
          totals.stages[stage],
        ]),
      ]),
    ),
    total: durationScaleFor([...rows.map((r) => r.total), totals.total]),
    reviewP75: durationScaleFor(rows.map((r) => r.reviewP75)),
  } as Record<CycleStage | 'total' | 'reviewP75', DurationScale>
  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_by_author_title()}</CardTitle>
        <CardDescription>{m.ct_by_author_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {basisCopy(basis).none}
          </p>
        ) : (
          <>
            {/* Phones: one card per author, since the columns do not fit */}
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
                        className="text-sm font-medium hover:underline focus-visible:underline focus-visible:outline-none aria-pressed:underline"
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
                        {formatDuration(row.total)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <CompositionBar composition={row.composition} />
                      </div>
                      <MainDriverPill driver={row.mainDriver} />
                    </div>
                    <dl className="text-muted-foreground flex flex-wrap gap-x-3 text-xs tabular-nums">
                      {stages.map((stage) => (
                        <div key={stage} className="flex gap-1">
                          <dt>{STAGE_LABEL[stage]}</dt>
                          <dd className="text-foreground">
                            {formatDuration(row.stages[stage])}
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
                    <TableHead>{m.ct_main_driver()}</TableHead>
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
                            className="hover:underline focus-visible:underline focus-visible:outline-none"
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
                            {formatDurationScaled(
                              row.stages[stage],
                              scale[stage],
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatDurationScaled(row.total, scale.total)}
                        </TableCell>
                        <TableCell>
                          <MainDriverPill driver={row.mainDriver} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatDurationScaled(row.reviewP75, scale.reviewP75)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaText delta={row.changeVsPrev} />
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
                        {formatDurationScaled(
                          totals.stages[stage],
                          scale[stage],
                        )}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatDurationScaled(totals.total, scale.total)}
                    </TableCell>
                    <TableCell colSpan={3} />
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

function MainDriverPill({ driver }: { driver: AuthorRow['mainDriver'] }) {
  if (driver === null) {
    return <span className="text-muted-foreground text-sm">—</span>
  }
  return (
    // Plain text color: the stage swatch may be muted by the page's focus
    <Badge variant="outline" className="font-normal">
      <span
        aria-hidden
        className="size-2 rounded-[2px]"
        style={{ backgroundColor: STAGE_COLOR_VAR[driver] }}
      />
      {STAGE_LABEL[driver]}
    </Badge>
  )
}

/** A person's change vs the previous period, without a good/bad color. */
function DeltaText({ delta }: { delta: CycleTimeDelta }) {
  if (delta.diff === null) {
    return <span className="text-muted-foreground text-sm">—</span>
  }
  const sign = delta.diff > 0 ? 'up' : delta.diff < 0 ? 'down' : 'flat'
  const Icon =
    sign === 'up' ? ArrowUpIcon : sign === 'down' ? ArrowDownIcon : MinusIcon
  return (
    <span
      // Neutral on purpose: this table is about where time goes, not about
      // ranking people, so a person's change is neither good nor bad
      className="text-muted-foreground inline-flex items-center justify-end gap-1 text-xs font-medium tabular-nums"
    >
      <Icon className="size-3" />
      <span>{formatSignedDuration(delta.diff)}</span>
      {delta.pct !== null && (
        <span className="text-muted-foreground">
          ({formatSignedPct(delta.pct)})
        </span>
      )}
    </span>
  )
}
