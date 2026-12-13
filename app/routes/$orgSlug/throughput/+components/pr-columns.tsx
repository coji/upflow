import type { ColumnDef, RowData } from '@tanstack/react-table'
import type { ComponentProps } from 'react'
import { AppSortableHeader } from '~/app/components/AppSortableHeader'
import { AuthorBadge } from '~/app/components/author-badge'
import { ExternalLink } from '~/app/components/external-link'
import { SizeBadgePopover } from '~/app/components/size-badge-popover'
import type { AppTableFeatures } from '~/app/components/table-features'
import { Badge, HStack } from '~/app/components/ui'
import { formatDate } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { getLocale } from '~/app/libs/locale'
import { formatDuration, type DurationUnit } from '~/app/libs/format-duration'
import { complexitySortingFn } from '~/app/libs/pr-classify'
import { m } from '~/app/paraglide/messages'

// Columns that every Throughput table (merged, deployed, ongoing) shows the
// same way. Each page adds its own date and duration columns after these.

type ThroughputColumn<T extends RowData> = ColumnDef<AppTableFeatures, T, any>

/** Fields a row needs for the identity columns: who, where, which PR, size. */
export type ThroughputPrRow = Omit<
  ComponentProps<typeof SizeBadgePopover>,
  'orgSlug'
> & {
  author: string
  authorDisplayName?: string | null
  repo: string
  title: string
  url: string
}

type KeysOfType<T, V> = {
  [K in keyof T]-?: T[K] extends V ? K : never
}[keyof T] &
  string

/** Author, repository, number, title and size: the columns that name the PR. */
export function prIdentityColumns<T extends ThroughputPrRow>(
  orgSlug: string,
): ThroughputColumn<T>[] {
  return [
    {
      accessorKey: 'author',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_author()} />
      ),
      cell: ({ row }) => (
        <AuthorBadge
          login={row.original.author}
          displayName={row.original.authorDisplayName}
        />
      ),
      enableHiding: false,
    },
    {
      accessorKey: 'repo',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_repo()} />
      ),
      cell: ({ cell }) => cell.getValue(),
      enableHiding: false,
    },
    {
      accessorKey: 'number',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_number()} />
      ),
      cell: ({ cell }) => cell.getValue(),
      enableHiding: false,
    },
    {
      accessorKey: 'title',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_title()} />
      ),
      cell: ({ row }) => (
        <ExternalLink
          href={row.original.url}
          className="block w-96 truncate underline-offset-2 hover:underline"
        >
          <span>{row.original.title}</span>
        </ExternalLink>
      ),
      enableHiding: false,
    },
    {
      accessorKey: 'complexity',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_size()} />
      ),
      cell: ({ row }) => (
        <SizeBadgePopover
          orgSlug={orgSlug}
          complexity={row.original.complexity}
          complexityReason={row.original.complexityReason}
          riskAreas={row.original.riskAreas}
          correctedComplexity={row.original.correctedComplexity}
          reason={row.original.reason}
          feedbackBy={row.original.feedbackBy}
          feedbackByLogin={row.original.feedbackByLogin}
          feedbackAt={row.original.feedbackAt}
          repositoryId={row.original.repositoryId}
          number={row.original.number}
        />
      ),
      sortFn: complexitySortingFn,
      enableHiding: false,
    },
  ]
}

/** A hideable column that shows a stored UTC time in the org's time zone. */
export function dateTimeColumn<T extends RowData>(options: {
  id: string
  accessorKey: KeysOfType<T, string | null | undefined>
  label: string
  timezone: string
}): ThroughputColumn<T> {
  const { id, accessorKey, label, timezone } = options
  return {
    accessorKey,
    header: ({ column }) => <AppSortableHeader column={column} title={label} />,
    id,
    meta: { label },
    cell: ({ row }) => {
      const value = row.original[accessorKey] as string | null | undefined
      return value
        ? formatDate(dayjs.utc(value).tz(timezone), 'fullDateTime', getLocale())
        : ''
    },
  } as ThroughputColumn<T>
}

/** Days from PR creation to a finish line, flagged when over the team goal. */
export function durationAgainstGoalColumn<
  T extends RowData & { achievement: boolean },
>(
  accessorKey: KeysOfType<T, number | null>,
  label: string,
  unit: DurationUnit,
): ThroughputColumn<T> {
  return {
    accessorKey,
    header: ({ column }) => <AppSortableHeader column={column} title={label} />,
    cell: ({ row }) => (
      <HStack>
        <div>
          {formatDuration(row.original[accessorKey] as number | null, unit)}
        </div>
        {!row.original.achievement && (
          <Badge variant="destructive">{m.badge_over_goal()}</Badge>
        )}
      </HStack>
    ),
    enableHiding: false,
  } as ThroughputColumn<T>
}
