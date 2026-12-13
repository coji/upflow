import {
  durationScaleFor,
  formatDuration,
  formatDurationScaled,
  type DurationScale,
} from '~/app/libs/format-duration'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { useState } from 'react'
import { AuthorBadge } from '~/app/components/author-badge'
import { ExternalLink } from '~/app/components/external-link'
import { Button } from '~/app/components/ui/button'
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
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { useTimezone } from '~/app/hooks/use-timezone'
import { formatDate } from '~/app/libs/date-format'
import { formatPrIdentifier } from '~/app/libs/format-pr'
import dayjs from '~/app/libs/dayjs'
import {
  BASIS_STAGES,
  sortPrRows,
  type Basis,
  type CycleStage,
  type PrRow,
  type PrSortKey,
  type SortDirection,
} from '../+functions/aggregate'
import { CompositionBar, compositionFromStageTimes } from './composition-bar'
import { STAGE_LABEL, basisCopy } from './stage-config'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

const PAGE_SIZE = 20

const STAGE_VALUE: Record<CycleStage, (row: PrRow) => number | null> = {
  coding: (r) => r.codingTime,
  pickup: (r) => r.pickupTime,
  review: (r) => r.reviewTime,
  deploy: (r) => r.deployTime,
}

interface PrTableProps {
  rows: PrRow[]
  basis: Basis
  selectedAuthor: string | null
  selectedRepositoryId: string | null
  onSelectAuthor: (author: string | null) => void
  onSelectRepository: (repositoryId: string | null) => void
}

interface SortState {
  key: PrSortKey
  direction: SortDirection
}

const DEFAULT_SORT: SortState = { key: 'total', direction: 'desc' }

const filterButtonClass =
  '-my-1 rounded-sm py-1 text-left hover:underline focus-visible:underline aria-pressed:font-medium'

export function PrTable({
  rows,
  basis,
  selectedAuthor,
  selectedRepositoryId,
  onSelectAuthor,
  onSelectRepository,
}: PrTableProps) {
  const timezone = useTimezone()
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const [page, setPage] = useState(0)
  const stages = BASIS_STAGES[basis]
  const copy = basisCopy(basis)

  const effectiveSort =
    sort.key === 'deploy' && !stages.includes('deploy') ? DEFAULT_SORT : sort
  const sorted = sortPrRows(rows, effectiveSort.key, effectiveSort.direction)
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageRows = sorted.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  )
  const scale = {
    ...Object.fromEntries(
      stages.map((stage) => [
        stage,
        durationScaleFor(sorted.map((r) => STAGE_VALUE[stage](r))),
      ]),
    ),
    total: durationScaleFor(sorted.map((r) => r.totalTime)),
  } as Record<CycleStage | 'total', DurationScale>

  const toggleSort = (key: PrSortKey) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'desc' ? 'asc' : 'desc' }
        : { key, direction: 'desc' },
    )
    setPage(0)
  }

  const sortHeader = (key: PrSortKey, label: string, className?: string) => (
    <TableHead
      className={className}
      aria-sort={
        effectiveSort.key === key
          ? effectiveSort.direction === 'asc'
            ? 'ascending'
            : 'descending'
          : undefined
      }
    >
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className="hover:text-foreground inline-flex items-center gap-1"
      >
        {label}
        {effectiveSort.key === key &&
          (effectiveSort.direction === 'desc' ? (
            <ArrowDownIcon className="size-3" aria-hidden />
          ) : (
            <ArrowUpIcon className="size-3" aria-hidden />
          ))}
      </button>
    </TableHead>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_pr_table_title()}</CardTitle>
        <CardDescription>{m.ct_pr_table_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{copy.emptyMessage}</p>
        ) : (
          <div className="space-y-2">
            <ul className="divide-y sm:hidden">
              {pageRows.map((row) => {
                const authorSelected =
                  selectedAuthor !== null &&
                  row.author.toLowerCase() === selectedAuthor.toLowerCase()
                const repositorySelected =
                  row.repositoryId === selectedRepositoryId
                return (
                  <li
                    key={`${row.repositoryId}:${row.number}`}
                    className="space-y-2 py-3 first:pt-0"
                  >
                    <ExternalLink
                      href={row.url}
                      className="block text-sm hover:underline"
                    >
                      <span className="text-muted-foreground mr-1 text-xs tabular-nums">
                        #{row.number}
                      </span>
                      <span className="text-primary font-medium text-pretty">
                        {row.title}
                      </span>
                    </ExternalLink>
                    <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <button
                        type="button"
                        aria-pressed={authorSelected}
                        onClick={() =>
                          onSelectAuthor(authorSelected ? null : row.author)
                        }
                        className={filterButtonClass}
                      >
                        <AuthorBadge
                          login={row.author}
                          displayName={row.authorDisplayName}
                        />
                      </button>
                      <button
                        type="button"
                        aria-pressed={repositorySelected}
                        onClick={() =>
                          onSelectRepository(
                            repositorySelected ? null : row.repositoryId,
                          )
                        }
                        className={filterButtonClass}
                      >
                        {row.repo}
                      </button>
                      <span className="tabular-nums">
                        {formatDate(
                          dayjs.utc(row.eventAt).tz(timezone),
                          'monthDay',
                          getLocale(),
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatDuration(row.totalTime)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <CompositionBar
                          composition={compositionFromStageTimes(row, stages)}
                        />
                      </div>
                    </div>
                    <dl className="text-muted-foreground flex flex-wrap gap-x-3 text-xs tabular-nums">
                      {stages.map((stage) => (
                        <div key={stage} className="flex gap-1">
                          <dt>{STAGE_LABEL[stage]}</dt>
                          <dd className="text-foreground">
                            {formatDuration(STAGE_VALUE[stage](row))}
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
                    <TableHead>{m.ct_pr()}</TableHead>
                    <TableHead>{m.ct_repository()}</TableHead>
                    <TableHead>{m.ct_author()}</TableHead>
                    <TableHead className="min-w-[120px]">
                      {m.ct_composition()}
                    </TableHead>
                    {stages.map((stage) =>
                      sortHeader(stage, STAGE_LABEL[stage], 'text-right'),
                    )}
                    {sortHeader('total', m.ct_total(), 'text-right')}
                    {sortHeader('date', copy.dateColumnLabel)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((row) => {
                    const authorSelected =
                      selectedAuthor !== null &&
                      row.author.toLowerCase() === selectedAuthor.toLowerCase()
                    const repositorySelected =
                      row.repositoryId === selectedRepositoryId
                    return (
                      <TableRow
                        key={`${row.repositoryId}:${row.number}`}
                        className="hover:bg-muted/50"
                      >
                        <TableCell className="max-w-[320px]">
                          <ExternalLink
                            href={row.url}
                            aria-label={m.ct_open_pr({
                              pr: formatPrIdentifier(row.repo, row.number),
                              title: row.title,
                            })}
                            className="hover:underline focus-visible:underline"
                          >
                            <div className="text-muted-foreground text-xs tabular-nums">
                              #{row.number}
                            </div>
                            <div className="text-primary line-clamp-1">
                              {row.title}
                            </div>
                          </ExternalLink>
                        </TableCell>
                        <TableCell className="text-sm">
                          <button
                            type="button"
                            aria-pressed={repositorySelected}
                            onClick={() =>
                              onSelectRepository(
                                repositorySelected ? null : row.repositoryId,
                              )
                            }
                            className={filterButtonClass}
                          >
                            {row.repo}
                          </button>
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            aria-pressed={authorSelected}
                            onClick={() =>
                              onSelectAuthor(authorSelected ? null : row.author)
                            }
                            className={filterButtonClass}
                          >
                            <AuthorBadge
                              login={row.author}
                              displayName={row.authorDisplayName}
                            />
                          </button>
                        </TableCell>
                        <TableCell>
                          <CompositionBar
                            composition={compositionFromStageTimes(row, stages)}
                          />
                        </TableCell>
                        {stages.map((stage) => (
                          <TableCell
                            key={stage}
                            className="text-right tabular-nums"
                          >
                            {formatDurationScaled(
                              STAGE_VALUE[stage](row),
                              scale[stage],
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatDurationScaled(row.totalTime, scale.total)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm tabular-nums">
                          {formatDate(
                            dayjs.utc(row.eventAt).tz(timezone),
                            'monthDay',
                            getLocale(),
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
              <span className="text-muted-foreground tabular-nums">
                {m.ct_page_range({
                  from: currentPage * PAGE_SIZE + 1,
                  to: Math.min((currentPage + 1) * PAGE_SIZE, sorted.length),
                  total: sorted.length,
                })}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                {m.ct_previous()}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= pageCount - 1}
                onClick={() => setPage(currentPage + 1)}
              >
                {m.ct_next()}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
