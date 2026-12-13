import type { ColumnDef } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import type { DurationUnit } from '~/app/libs/format-duration'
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
      id: 'First Review',
      accessorKey: 'firstReviewedAt',
      label: m.col_first_review(),
      timezone,
    }),
    dateTimeColumn<PullRequest>({
      id: 'Merged',
      accessorKey: 'mergedAt',
      label: m.col_merged(),
      timezone,
    }),
    durationAgainstGoalColumn<PullRequest>(
      'createAndMergeDiff',
      m.col_time_to_merge(),
      unit,
    ),
    ...hidePrActionsColumn<PullRequest>(isAdmin, (r) => r.title),
  ]
}
