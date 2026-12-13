import { formatDuration } from '~/app/libs/format-duration'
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
import dayjs from '~/app/libs/dayjs'
import { isOrgAdmin } from '~/app/libs/member-role'
import { loadPrScope } from '~/app/services/pr-query/scope.server'
import { loadHiddenPrSummary } from '~/app/services/pr-title-filter/filter-state.server'
import { median as calcMedian } from '~/app/libs/stats'
import { orgContext, teamContext } from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { StatCard, formatRate } from '../+components/stat-card'
import { BusinessDaysOption } from '../+components/throughput-controls'
import { isBusinessDaysOnly } from '../+functions/week-range'
import { createColumns } from './+columns'
import {
  countOngoingPullRequests,
  getOngoingPullRequestReport,
} from './+functions/queries.server'
import type { Route } from './+types/index'
import { DurationBasisNote } from '../+components/duration-basis-note'
import { PrCard } from '../+components/pr-card'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: () => ({
    label: 'Ongoing',
  }),
}

export type PullRequest = Awaited<
  ReturnType<typeof getOngoingPullRequestReport>
>[0]

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)

  const teamParam = context.get(teamContext)
  const businessDaysOnly = isBusinessDaysOnly(url.searchParams)

  const now = dayjs().utc().toISOString()
  const scope = await loadPrScope(url, organization.id, teamParam || null)

  const [pullRequests, hiddenPrs] = await Promise.all([
    getOngoingPullRequestReport(scope, now, { businessDaysOnly }),
    loadHiddenPrSummary(scope.filter, (breakdown) =>
      countOngoingPullRequests(scope, now, breakdown),
    ),
  ])

  const ages = pullRequests
    .map((pr) => pr.createAndNowDiff)
    .filter((v): v is number => v !== null)
  const median = calcMedian(ages)

  return {
    pullRequests,
    median,
    businessDaysOnly,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export default function OngoingPage({
  loaderData: { pullRequests, median, businessDaysOnly, hiddenPrs, isAdmin },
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
          <PageHeaderTitle>Ongoing</PageHeaderTitle>
          <PageHeaderDescription>
            {m.throughput_ongoing_description()}
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions>
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
        </PageHeaderActions>
      </PageHeader>

      <AppDataTable
        columns={columns}
        data={pullRequests}
        getRowId={(row) => `${row.repositoryId}:${row.number}`}
        renderCard={(pr) => (
          <PrCard
            pr={pr}
            orgSlug={orgSlug}
            isAdmin={isAdmin}
            durationLabel={m.col_duration()}
            duration={pr.createAndNowDiff}
          />
        )}
        optionsChildren={
          <BusinessDaysOption businessDaysOnly={businessDaysOnly} />
        }
      >
        <div className="grid grid-cols-2 gap-2 sm:gap-4">
          <StatCard value={pullRequests.length} label="Ongoing" />
          <StatCard
            value={formatDuration(median)}
            label={m.throughput_stat_median_age()}
          />
        </div>
        <DurationBasisNote businessDaysOnly={businessDaysOnly} />
      </AppDataTable>
    </Stack>
  )
}
