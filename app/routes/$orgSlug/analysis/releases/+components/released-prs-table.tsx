import { formatDuration } from '~/app/libs/format-duration'
import { XIcon } from 'lucide-react'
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
import { RELEASE_STAGES, type ReleasedPrRow } from '../+functions/aggregate'
import { RELEASE_STAGE_LABEL } from './stage-config'

const STAGE_TIME: Record<
  (typeof RELEASE_STAGES)[number],
  (row: ReleasedPrRow) => number | null
> = {
  coding: (r) => r.codingTime,
  pickup: (r) => r.pickupTime,
  review: (r) => r.reviewTime,
  deploy: (r) => r.deployTime,
}

interface ReleasedPrsTableProps {
  date: string
  rows: ReleasedPrRow[]
  onClear: () => void
}

export function ReleasedPrsTable({
  date,
  rows,
  onClear,
}: ReleasedPrsTableProps) {
  const timezone = useTimezone()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Released on {date}</CardTitle>
        <CardDescription>
          {rows.length} PR{rows.length === 1 ? '' : 's'}, longest first.
        </CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={onClear}>
            {date}
            <XIcon className="size-3" aria-hidden />
            <span className="sr-only">Clear release date</span>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>PR</TableHead>
                <TableHead>Author</TableHead>
                <TableHead>Merged</TableHead>
                {RELEASE_STAGES.map((stage) => (
                  <TableHead key={stage} className="text-right">
                    {RELEASE_STAGE_LABEL[stage]}
                  </TableHead>
                ))}
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={`${row.repositoryId}:${row.number}`}>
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
                  <TableCell className="text-muted-foreground text-sm tabular-nums">
                    {row.mergedAt
                      ? dayjs.utc(row.mergedAt).tz(timezone).format('MMM D')
                      : '—'}
                  </TableCell>
                  {RELEASE_STAGES.map((stage) => (
                    <TableCell key={stage} className="text-right tabular-nums">
                      {formatDuration(STAGE_TIME[stage](row))}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatDuration(row.totalTime)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
