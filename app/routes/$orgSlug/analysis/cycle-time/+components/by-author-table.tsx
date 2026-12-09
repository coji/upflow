import {
  formatDuration,
  formatSignedDuration,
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
import { heatBackground } from '~/app/libs/heat-background'
import { cn } from '~/app/libs/utils'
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
  const stageMax = Object.fromEntries(
    stages.map((stage) => [
      stage,
      Math.max(0, ...rows.map((r) => r.stages[stage] ?? 0)),
    ]),
  ) as Record<CycleStage, number>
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
          <div className="overflow-x-auto">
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
                  <TableHead className="text-right">{m.ct_vs_prev()}</TableHead>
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
                          style={{
                            backgroundColor: heatBackground(
                              STAGE_COLOR_VAR[stage],
                              row.stages[stage],
                              stageMax[stage],
                            ),
                          }}
                        >
                          {formatDuration(row.stages[stage])}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatDuration(row.total)}
                      </TableCell>
                      <TableCell>
                        <MainDriverPill driver={row.mainDriver} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatDuration(row.reviewP75)}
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
                    <TableCell key={stage} className="text-right tabular-nums">
                      {formatDuration(totals.stages[stage])}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatDuration(totals.total)}
                  </TableCell>
                  <TableCell colSpan={3} />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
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
    <Badge
      variant="outline"
      className="font-normal"
      style={{
        borderColor: STAGE_COLOR_VAR[driver],
        color: STAGE_COLOR_VAR[driver],
      }}
    >
      {STAGE_LABEL[driver]}
    </Badge>
  )
}

function DeltaText({ delta }: { delta: CycleTimeDelta }) {
  if (delta.diff === null) {
    return <span className="text-muted-foreground text-sm">—</span>
  }
  const sign = delta.diff > 0 ? 'up' : delta.diff < 0 ? 'down' : 'flat'
  const Icon =
    sign === 'up' ? ArrowUpIcon : sign === 'down' ? ArrowDownIcon : MinusIcon
  return (
    <span
      className={cn(
        'inline-flex items-center justify-end gap-1 text-xs font-medium tabular-nums',
        sign === 'up' && 'text-rose-600 dark:text-rose-400',
        sign === 'down' && 'text-emerald-600 dark:text-emerald-400',
        sign === 'flat' && 'text-muted-foreground',
      )}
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
