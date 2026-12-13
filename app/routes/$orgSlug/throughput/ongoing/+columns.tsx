import type { ColumnDef } from '@tanstack/react-table'
import { AppSortableHeader } from '~/app/components/AppSortableHeader'
import type { AppTableFeatures } from '~/app/components/table-features'
import { formatDuration, type DurationUnit } from '~/app/libs/format-duration'
import { m } from '~/app/paraglide/messages'
import { hidePrActionsColumn } from '~/app/routes/$orgSlug/+components/hide-prs-by-title-menu'
import { dateTimeColumn, prIdentityColumns } from '../+components/pr-columns'
import type { PullRequest } from './index'

export function createColumns(
  timezone: string,
  orgSlug: string,
  isAdmin: boolean,
  unit: DurationUnit,
): ColumnDef<AppTableFeatures, PullRequest, any>[] {
  return [
    ...prIdentityColumns<PullRequest>(orgSlug),
    dateTimeColumn<PullRequest>({
      id: 'First Commit',
      accessorKey: 'firstCommittedAt',
      label: m.col_first_commit(),
      timezone,
    }),
    dateTimeColumn<PullRequest>({
      id: 'PR Created',
      accessorKey: 'pullRequestCreatedAt',
      label: m.col_pr_created(),
      timezone,
    }),
    dateTimeColumn<PullRequest>({
      id: 'First Review',
      accessorKey: 'firstReviewedAt',
      label: m.col_first_review(),
      timezone,
    }),
    {
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_duration()} />
      ),
      id: 'Duration',
      meta: { label: m.col_duration() },
      accessorFn: ({ createAndNowDiff }) => createAndNowDiff,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatDuration(row.original.createAndNowDiff, unit)}
        </span>
      ),
      enableHiding: false,
    },
    ...hidePrActionsColumn<PullRequest>(isAdmin, (r) => r.title),
  ]
}
