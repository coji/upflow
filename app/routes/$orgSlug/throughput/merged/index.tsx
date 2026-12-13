import { useMemo } from 'react'
import { AppDataTable } from '~/app/components/AppDataTable'
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import { Stack } from '~/app/components/ui'
import { useTimezone } from '~/app/hooks/use-timezone'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { m } from '~/app/paraglide/messages'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { loadPrScope } from '~/app/services/pr-query/scope.server'
import { loadHiddenPrSummary } from '~/app/services/pr-title-filter/filter-state.server'
import { DurationBasisNote } from '../+components/duration-basis-note'
import { GoalStats } from '../+components/goal-stats'
import { PrCard } from '../+components/pr-card'
import {
  BusinessDaysOption,
  ThroughputWeekPicker,
} from '../+components/throughput-controls'
import { calcStats } from '../+functions/calc-stats'
import {
  isBusinessDaysOnly,
  parseThroughputWeek,
} from '../+functions/week-range'
import { createColumns } from './+columns'
import {
  countMergedPullRequests,
  getMergedPullRequestReport,
} from './+functions/queries.server'
import type { Route } from './+types/index'

export const handle = {
  breadcrumb: () => ({ label: 'Merged' }),
}

export type PullRequest = Awaited<
  ReturnType<typeof getMergedPullRequestReport>
>[0]

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const objective = 2.0
  const timezone = context.get(timezoneContext)
  const teamParam = context.get(teamContext)
  const businessDaysOnly = isBusinessDaysOnly(url.searchParams)
  const { weekStart, range, prevRange } = parseThroughputWeek(
    url.searchParams,
    timezone,
  )

  const scope = await loadPrScope(url, organization.id, teamParam || null)
  const options = { objective, businessDaysOnly }

  const [pullRequests, prevPullRequests, hiddenPrs] = await Promise.all([
    getMergedPullRequestReport(scope, range, options),
    getMergedPullRequestReport(scope, prevRange, options),
    loadHiddenPrSummary(scope.filter, (breakdown) =>
      countMergedPullRequests(scope, range, breakdown),
    ),
  ])

  return {
    pullRequests,
    weekStart,
    objective,
    stats: calcStats(pullRequests, (pr) => pr.createAndMergeDiff),
    prev: calcStats(prevPullRequests, (pr) => pr.createAndMergeDiff),
    businessDaysOnly,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export default function MergedPage({
  loaderData: {
    pullRequests,
    weekStart,
    objective,
    stats,
    prev,
    businessDaysOnly,
    hiddenPrs,
    isAdmin,
  },
  params: { orgSlug },
}: Route.ComponentProps) {
  const timezone = useTimezone()
  const columns = useMemo(
    () => createColumns(timezone, orgSlug, isAdmin),
    [timezone, orgSlug, isAdmin],
  )

  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Merged</PageHeaderTitle>
          <PageHeaderDescription>
            {m.throughput_merged_description()}
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions>
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
        </PageHeaderActions>
      </PageHeader>

      <AppDataTable
        title={<ThroughputWeekPicker weekStart={weekStart} />}
        columns={columns}
        data={pullRequests}
        getRowId={(row) => `${row.repositoryId}:${row.number}`}
        renderCard={(pr) => (
          <PrCard
            pr={pr}
            orgSlug={orgSlug}
            isAdmin={isAdmin}
            durationLabel={m.col_time_to_merge()}
            duration={pr.createAndMergeDiff}
            overGoal={!pr.achievement}
          />
        )}
        optionsChildren={
          <BusinessDaysOption businessDaysOnly={businessDaysOnly} />
        }
      >
        <GoalStats
          stats={stats}
          prev={prev}
          objective={objective}
          countLabel="Merged"
          medianLabel={m.throughput_stat_median_time_to_merge()}
        />
        <DurationBasisNote businessDaysOnly={businessDaysOnly} />
      </AppDataTable>
    </Stack>
  )
}
