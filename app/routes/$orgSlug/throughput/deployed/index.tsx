import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { AppDataTable } from '~/app/components/AppDataTable'
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import { Stack } from '~/app/components/ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import { useTimezone } from '~/app/hooks/use-timezone'
import { durationUnitFor } from '~/app/libs/format-duration'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  orgContext,
  teamContext,
  durationBasisContext,
  timezoneContext,
} from '~/app/middleware/context'
import { m } from '~/app/paraglide/messages'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { loadPrScope } from '~/app/services/pr-query/scope.server'
import { loadHiddenPrSummary } from '~/app/services/pr-title-filter/filter-state.server'
import { DurationBasisNote } from '../+components/duration-basis-note'
import { GoalStats } from '../+components/goal-stats'
import { PrCard } from '../+components/pr-card'
import { ThroughputWeekPicker } from '../+components/throughput-controls'
import { calcStats } from '../+functions/calc-stats'
import { parseThroughputWeek } from '../+functions/week-range'
import { createColumns } from './+columns'
import {
  countDeployedPullRequests,
  getDeployedPullRequestReport,
  listDeployedReleaseStreams,
} from './+functions/queries.server'
import type { Route } from './+types/index'

export const handle = {
  breadcrumb: () => ({ label: 'Deployed' }),
}

export type PullRequest = Awaited<
  ReturnType<typeof getDeployedPullRequestReport>
>[0]

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const objective = 3.0
  const timezone = context.get(timezoneContext)

  const teamParam = context.get(teamContext)
  const businessDaysOnly = context.get(durationBasisContext) === 'business'
  const {
    weekStart,
    range: week,
    prevRange: prevWeek,
  } = parseThroughputWeek(url.searchParams, timezone)

  const [scope, releaseStreams] = await Promise.all([
    loadPrScope(url, organization.id, teamParam || null),
    listDeployedReleaseStreams(organization.id),
  ])
  const streamParam = url.searchParams.get('stream')
  const releaseStreamId = releaseStreams.some((s) => s.id === streamParam)
    ? streamParam
    : null

  const range = { ...week, releaseStreamId }
  const prevRange = { ...prevWeek, releaseStreamId }
  const options = { objective, businessDaysOnly, timezone }

  const [pullRequests, prevPullRequests, hiddenPrs] = await Promise.all([
    getDeployedPullRequestReport(scope, range, options),
    getDeployedPullRequestReport(scope, prevRange, options),
    loadHiddenPrSummary(scope.filter, (breakdown) =>
      countDeployedPullRequests(scope, range, breakdown),
    ),
  ])

  return {
    pullRequests,
    weekStart,
    objective,
    stats: calcStats(pullRequests, (pr) => pr.createAndDeployDiff),
    prev: calcStats(prevPullRequests, (pr) => pr.createAndDeployDiff),
    businessDaysOnly,
    releaseStreamId,
    releaseStreams,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export default function DeployedPage({
  loaderData: {
    pullRequests,
    weekStart,
    objective,
    stats,
    prev,
    businessDaysOnly,
    releaseStreamId,
    releaseStreams,
    hiddenPrs,
    isAdmin,
  },
  params: { orgSlug },
}: Route.ComponentProps) {
  const [, setSearchParams] = useSearchParams()
  const timezone = useTimezone()
  const unit = durationUnitFor([
    ...pullRequests.flatMap((pr) => [pr.createAndDeployDiff, pr.deployTime]),
    objective,
    stats.median,
    prev.median,
  ])
  const columns = useMemo(
    () => createColumns(timezone, orgSlug, isAdmin, unit),
    [timezone, orgSlug, isAdmin, unit],
  )

  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Deployed</PageHeaderTitle>
          <PageHeaderDescription>
            {m.throughput_deployed_description()}
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions>
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
          {releaseStreams.length > 0 && (
            <Select
              value={releaseStreamId ?? 'all'}
              onValueChange={(value) => {
                setSearchParams(
                  (prevParams) => {
                    if (value === 'all') prevParams.delete('stream')
                    else prevParams.set('stream', value)
                    return prevParams
                  },
                  { preventScrollReset: true },
                )
              }}
            >
              <SelectTrigger
                className="w-[240px]"
                aria-label={m.release_stream_filter_label()}
              >
                <SelectValue placeholder={m.release_stream_filter_all()} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {m.release_stream_filter_all()}
                </SelectItem>
                {releaseStreams.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.owner}/{s.repo} · {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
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
            durationLabel={m.col_time_to_deploy()}
            duration={pr.createAndDeployDiff}
            unit={unit}
            overGoal={!pr.achievement}
          />
        )}
      >
        <GoalStats
          stats={stats}
          prev={prev}
          objective={objective}
          unit={unit}
          countLabel={m.throughput_stat_deployed()}
          medianLabel={m.throughput_stat_median_time_to_deploy()}
        />
        <DurationBasisNote
          businessDaysOnly={businessDaysOnly}
          isAdmin={isAdmin}
        />
      </AppDataTable>
    </Stack>
  )
}
