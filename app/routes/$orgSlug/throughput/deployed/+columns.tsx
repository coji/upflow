import type { ColumnDef } from '@tanstack/react-table'
import { AppSortableHeader } from '~/app/components/AppSortableHeader'
import type { AppTableFeatures } from '~/app/components/table-features'
import { formatDuration, type DurationUnit } from '~/app/libs/format-duration'
import { m } from '~/app/paraglide/messages'
import { hidePrActionsColumn } from '~/app/routes/$orgSlug/+components/hide-prs-by-title-menu'
import {
  dateTimeColumn,
  durationAgainstGoalColumn,
  prIdentityColumns,
} from '../+components/pr-columns'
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
      id: 'Merged',
      accessorKey: 'mergedAt',
      label: m.col_merged(),
      timezone,
    }),
    dateTimeColumn<PullRequest>({
      id: 'Released',
      accessorKey: 'releasedAt',
      label: m.col_released(),
      timezone,
    }),
    {
      accessorKey: 'deployTime',
      header: ({ column }) => (
        <AppSortableHeader column={column} title={m.col_deploy_time()} />
      ),
      cell: ({ row }) =>
        row.original.deployTime != null ? (
          <div>{formatDuration(row.original.deployTime, unit)}</div>
        ) : null,
    },
    durationAgainstGoalColumn<PullRequest>(
      'createAndDeployDiff',
      m.col_time_to_deploy(),
      unit,
    ),
    ...hidePrActionsColumn<PullRequest>(isAdmin, (r) => r.title),
  ]
}
