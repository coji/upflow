import { formatDuration } from '~/app/libs/format-duration'
import { ArrowDownIcon, ArrowUpIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { AuthorBadge } from '~/app/components/author-badge'
import { ExternalLink } from '~/app/components/external-link'
import { Button } from '~/app/components/ui/button'
import {
  Card,
  CardAction,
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
import dayjs from '~/app/libs/dayjs'
import { formatPrIdentifier } from '~/app/libs/format-pr'
import {
  sortPrRows,
  type LongestPrRow,
  type PrSortKey,
  type SortDirection,
} from '../+functions/aggregate'
import { CompositionBar, compositionFromStageTimes } from './composition-bar'

const PAGE_SIZE = 20

interface MergedPrsTableProps {
  rows: LongestPrRow[]
  /** 作成者で絞り込んでいるときの表示名。null なら全員 */
  authorFilterLabel: string | null
  onClearAuthorFilter: () => void
}

interface SortState {
  key: PrSortKey
  direction: SortDirection
}

const DEFAULT_SORT: SortState = { key: 'total', direction: 'desc' }

export function MergedPrsTable({
  rows,
  authorFilterLabel,
  onClearAuthorFilter,
}: MergedPrsTableProps) {
  const timezone = useTimezone()
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const [page, setPage] = useState(0)

  const sorted = sortPrRows(rows, sort.key, sort.direction)
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageRows = sorted.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  )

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
        sort.key === key
          ? sort.direction === 'asc'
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
        {sort.key === key &&
          (sort.direction === 'desc' ? (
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
        <CardTitle>Merged PRs</CardTitle>
        <CardDescription>
          Every merged PR in this period, longest first. Click a column to sort,
          or an author in the table above to narrow the list.
        </CardDescription>
        {authorFilterLabel !== null && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={onClearAuthorFilter}>
              {authorFilterLabel}
              <XIcon className="size-3" aria-hidden />
              <span className="sr-only">Clear author filter</span>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No merged pull requests in this period.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PR</TableHead>
                    <TableHead>Author</TableHead>
                    <TableHead className="min-w-[120px]">Composition</TableHead>
                    {sortHeader('coding', 'Coding', 'text-right')}
                    {sortHeader('pickup', 'Pickup', 'text-right')}
                    {sortHeader('review', 'Review', 'text-right')}
                    {sortHeader('total', 'Total', 'text-right')}
                    {sortHeader('mergedAt', 'Merged')}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((row) => (
                    <TableRow
                      key={`${row.repositoryId}:${row.number}`}
                      className="hover:bg-muted/50"
                    >
                      <TableCell className="max-w-[320px]">
                        <ExternalLink
                          href={row.url}
                          aria-label={`Open ${formatPrIdentifier(row.repo, row.number)}: ${row.title}`}
                          className="hover:underline focus-visible:underline focus-visible:outline-none"
                        >
                          <div className="text-muted-foreground text-xs tabular-nums">
                            {formatPrIdentifier(row.repo, row.number)}
                          </div>
                          <div className="text-primary line-clamp-1">
                            {row.title}
                          </div>
                        </ExternalLink>
                      </TableCell>
                      <TableCell>
                        <AuthorBadge
                          login={row.author}
                          displayName={row.authorDisplayName}
                        />
                      </TableCell>
                      <TableCell>
                        <CompositionBar
                          composition={compositionFromStageTimes(row)}
                        />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatDuration(row.codingTime)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatDuration(row.pickupTime)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatDuration(row.reviewTime)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatDuration(row.totalTime)}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm tabular-nums">
                        {dayjs.utc(row.mergedAt).tz(timezone).format('MMM D')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-end gap-2 text-sm">
              <span className="text-muted-foreground tabular-nums">
                {currentPage * PAGE_SIZE + 1}–
                {Math.min((currentPage + 1) * PAGE_SIZE, sorted.length)} of{' '}
                {sorted.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= pageCount - 1}
                onClick={() => setPage(currentPage + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
