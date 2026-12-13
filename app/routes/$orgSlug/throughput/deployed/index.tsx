import {
  DURATION_DISPLAY_PRECISION_DAYS,
  formatDuration,
  formatSignedDuration,
} from '~/app/libs/format-duration'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { AppDataTable } from '~/app/components'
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
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from '~/app/components/ui/dropdown-menu'
import WeeklyCalendar from '~/app/components/week-calendar'
import { useTimezone } from '~/app/hooks/use-timezone'
import { getEndOfWeek, getStartOfWeek, parseDate } from '~/app/libs/date-utils'
import dayjs from '~/app/libs/dayjs'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadHiddenPrSummary,
  loadPrFilterState,
} from '~/app/services/pr-title-filter.server'
import {
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { DiffBadge } from '../+components/diff-badge'
import { StatCard, formatRate } from '../+components/stat-card'
import { calcStats } from '../+functions/calc-stats'
import { createColumns } from './+columns'
import {
  countDeployedPullRequests,
  getDeployedPullRequestReport,
  listDeployedReleaseStreams,
} from './+functions/queries.server'
import type { Route } from './+types/index'
import { DurationBasisNote } from '../+components/duration-basis-note'
import { PrCard } from '../+components/pr-card'
import { m } from '~/app/paraglide/messages'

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

  const fromParam = url.searchParams.get('from')
  const toParam = url.searchParams.get('to')
  const teamParam = context.get(teamContext)
  const businessDaysOnly = url.searchParams.get('businessDays') !== '0'

  let fromDate: dayjs.Dayjs
  let toDate: dayjs.Dayjs
  if (fromParam && toParam) {
    fromDate = parseDate(fromParam, timezone)
    toDate = parseDate(toParam, timezone).add(1, 'day').subtract(1, 'second')
  } else {
    fromDate = getStartOfWeek(undefined, timezone)
    toDate = getEndOfWeek(undefined, timezone)
  }

  const prevFrom = fromDate.subtract(7, 'day')
  const prevTo = toDate.subtract(7, 'day')

  const [filter, releaseStreams] = await Promise.all([
    loadPrFilterState(url, organization.id),
    listDeployedReleaseStreams(organization.id),
  ])
  const streamParam = url.searchParams.get('stream')
  const releaseStreamId = releaseStreams.some((s) => s.id === streamParam)
    ? streamParam
    : null

  const fromIso = fromDate.utc().toISOString()
  const toIso = toDate.utc().toISOString()

  const [pullRequests, prevPullRequests, hiddenPrs] = await Promise.all([
    getDeployedPullRequestReport(
      organization.id,
      fromIso,
      toIso,
      objective,
      teamParam || undefined,
      businessDaysOnly,
      filter.normalizedPatterns,
      filter.prTypes,
      releaseStreamId,
    ),
    getDeployedPullRequestReport(
      organization.id,
      prevFrom.utc().toISOString(),
      prevTo.utc().toISOString(),
      objective,
      teamParam || undefined,
      businessDaysOnly,
      filter.normalizedPatterns,
      filter.prTypes,
      releaseStreamId,
    ),
    loadHiddenPrSummary(filter, (breakdown) =>
      countDeployedPullRequests(
        organization.id,
        fromIso,
        toIso,
        teamParam || undefined,
        breakdown,
        releaseStreamId,
      ),
    ),
  ])

  const stats = calcStats(pullRequests, (pr) => pr.createAndDeployDiff)
  const prevStats = calcStats(prevPullRequests, (pr) => pr.createAndDeployDiff)

  return {
    pullRequests,
    from: fromDate.toISOString(),
    objective,
    ...stats,
    prev: prevStats,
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
    from,
    objective,
    count,
    achievementRate,
    median,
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
  const columns = useMemo(
    () => createColumns(timezone, orgSlug, isAdmin),
    [timezone, orgSlug, isAdmin],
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
        title={
          <WeeklyCalendar
            value={from}
            onWeekChange={(start) => {
              setSearchParams((prevParams) => {
                prevParams.set(
                  'from',
                  dayjs(start).tz(timezone).format('YYYY-MM-DD'),
                )
                prevParams.set(
                  'to',
                  dayjs(start).tz(timezone).add(6, 'day').format('YYYY-MM-DD'),
                )
                return prevParams
              })
            }}
          />
        }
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
            overGoal={!pr.achievement}
          />
        )}
        optionsChildren={
          <>
            <DropdownMenuLabel>
              {m.throughput_option_duration()}
            </DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={businessDaysOnly}
              onCheckedChange={(checked) => {
                setSearchParams((prevParams) => {
                  if (checked) {
                    prevParams.delete('businessDays')
                  } else {
                    prevParams.set('businessDays', '0')
                  }
                  return prevParams
                })
              }}
            >
              {m.throughput_option_business_days_only()}
            </DropdownMenuCheckboxItem>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          <StatCard value={count} label="Deployed">
            <DiffBadge
              value={count}
              prevValue={prev.count}
              format={(d) => `${d >= 0 ? '+' : ''}${d}`}
              neutral
            />
          </StatCard>
          <StatCard
            value={formatDuration(median)}
            label={m.throughput_stat_median_time_to_deploy()}
          >
            {median !== null && (
              <DiffBadge
                value={median}
                prevValue={prev.median}
                format={formatSignedDuration}
                precision={DURATION_DISPLAY_PRECISION_DAYS}
                invertColor
              />
            )}
          </StatCard>
          <StatCard
            value={formatRate(achievementRate)}
            label={m.throughput_stat_achievement()}
          >
            <DiffBadge
              value={achievementRate}
              prevValue={prev.achievementRate}
              format={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}pt`}
            />
            <div className="text-muted-foreground text-xs text-balance">
              {/* The count tells how much weight the rate can bear (100% of 1 PR is not 100% of 40) */}
              {m.throughput_stat_goal({
                duration: formatDuration(objective),
                count,
              })}
            </div>
          </StatCard>
        </div>
        <DurationBasisNote businessDaysOnly={businessDaysOnly} />
      </AppDataTable>
    </Stack>
  )
}
