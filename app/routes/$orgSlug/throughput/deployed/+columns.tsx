import { formatDuration } from '~/app/libs/format-duration'
import type { ColumnDef } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import { AppSortableHeader } from '~/app/components'
import { AuthorBadge } from '~/app/components/author-badge'
import { ExternalLink } from '~/app/components/external-link'
import { SizeBadgePopover } from '~/app/components/size-badge-popover'
import { Badge, HStack } from '~/app/components/ui'
import dayjs from '~/app/libs/dayjs'
import { complexitySortingFn } from '~/app/libs/pr-classify'
import { hidePrActionsColumn } from '~/app/routes/$orgSlug/+components/hide-prs-by-title-menu'
import type { PullRequest } from './index'
import { m } from '~/app/paraglide/messages'

export function createColumns(
  timezone: string,
  orgSlug: string,
  isAdmin: boolean,
): ColumnDef<AppTableFeatures, PullRequest, any>[] {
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
          className="block w-96 truncate text-blue-600 hover:underline dark:text-blue-400"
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
    {
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_first_commit()} />
      ),
      id: 'First Commit',
      meta: { label: m.col_first_commit() },
      accessorKey: 'firstCommittedAt',
      cell: ({ row }) =>
        row.original.firstCommittedAt
          ? dayjs
              .utc(row.original.firstCommittedAt)
              .tz(timezone)
              .format('YYYY-MM-DD HH:mm')
          : '',
    },
    {
      accessorKey: 'pullRequestCreatedAt',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_pr_created()} />
      ),
      id: 'PR Created',
      meta: { label: m.col_pr_created() },
      cell: ({ row }) =>
        row.original.pullRequestCreatedAt
          ? dayjs
              .utc(row.original.pullRequestCreatedAt)
              .tz(timezone)
              .format('YYYY-MM-DD HH:mm')
          : '',
    },
    {
      accessorKey: 'mergedAt',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_merged()} />
      ),
      id: 'Merged',
      meta: { label: m.col_merged() },
      cell: ({ row }) =>
        row.original.mergedAt
          ? dayjs
              .utc(row.original.mergedAt)
              .tz(timezone)
              .format('YYYY-MM-DD HH:mm')
          : '',
    },
    {
      accessorKey: 'releasedAt',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_released()} />
      ),
      id: 'Released',
      meta: { label: m.col_released() },
      cell: ({ row }) =>
        row.original.releasedAt
          ? dayjs
              .utc(row.original.releasedAt)
              .tz(timezone)
              .format('YYYY-MM-DD HH:mm')
          : '',
    },
    {
      accessorKey: 'deployTime',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_deploy_time()} />
      ),
      cell: ({ row }) =>
        row.original.deployTime != null ? (
          <div>{formatDuration(row.original.deployTime)}</div>
        ) : null,
    },
    {
      accessorKey: 'createAndDeployDiff',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_time_to_deploy()} />
      ),
      cell: ({ row }) => (
        <HStack>
          <div>{formatDuration(row.original.createAndDeployDiff)}</div>
          {!row.original.achievement && (
            <Badge variant="destructive">{m.badge_over_goal()}</Badge>
          )}
        </HStack>
      ),
      enableHiding: false,
    },
    ...hidePrActionsColumn<PullRequest>(isAdmin, (r) => r.title),
  ]
}
