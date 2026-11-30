import { formatDuration } from '~/app/libs/format-duration'
import { ChevronRightIcon } from 'lucide-react'
import { AuthorBadge } from '~/app/components/author-badge'
import { ExternalLink } from '~/app/components/external-link'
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
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { useTimezone } from '~/app/hooks/use-timezone'
import dayjs from '~/app/libs/dayjs'
import { formatPrIdentifier } from '~/app/libs/format-pr'
import type { LongestPrRow } from '../+functions/aggregate'
import { CompositionBar, compositionFromStageTimes } from './composition-bar'
import { STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'

interface LongestPrsTableProps {
  rows: LongestPrRow[]
}

export function LongestPrsTable({ rows }: LongestPrsTableProps) {
  const timezone = useTimezone()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Longest Cycle Time PRs</CardTitle>
        <CardDescription>
          Merged PRs ranked by total time. Click the PR title to open the pull
          request in a new tab.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No merged pull requests in this period.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>PR</TableHead>
                  <TableHead>Author</TableHead>
                  <TableHead className="min-w-[160px]">Composition</TableHead>
                  <TableHead>Bottleneck</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Merged</TableHead>
                  <TableHead className="w-8" aria-hidden />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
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
                    <TableCell>
                      {row.bottleneck ? (
                        <Badge
                          variant="outline"
                          className="font-normal"
                          style={{
                            borderColor: STAGE_COLOR_VAR[row.bottleneck],
                            color: STAGE_COLOR_VAR[row.bottleneck],
                          }}
                        >
                          {STAGE_LABEL[row.bottleneck]}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {row.state}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatDuration(row.totalTime)}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm tabular-nums">
                      {dayjs.utc(row.mergedAt).tz(timezone).format('MMM D')}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <ChevronRightIcon className="size-4" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
