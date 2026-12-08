import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import { Stack } from '~/app/components/ui/stack'
import { ToggleGroup, ToggleGroupItem } from '~/app/components/ui/toggle-group'
import { calcSinceDate } from '~/app/libs/date-utils'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadHiddenPrSummary,
  loadPrFilterState,
} from '~/app/libs/pr-title-filter.server'
import {
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { ReleaseTable } from './+components/release-table'
import { ReleaseTrendChart } from './+components/release-trend-chart'
import { ReleasedPrsTable } from './+components/released-prs-table'
import {
  groupByReleaseDate,
  releasedPrsOn,
  summarizeStages,
  type MetricMode,
} from './+functions/aggregate'
import {
  countReleasedPullRequests,
  getReleasedPrRows,
  listReleaseRepositories,
} from './+functions/queries.server'
import type { Route } from './+types/index'

export const handle = {
  breadcrumb: () => ({ label: 'Releases' }),
}

const PERIOD_OPTIONS = [
  { value: '1', label: '1 month' },
  { value: '3', label: '3 months' },
  { value: '6', label: '6 months' },
  { value: '12', label: '1 year' },
] as const

const VALID_PERIODS = [1, 3, 6, 12] as const
const DEFAULT_PERIOD = 3

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const timezone = context.get(timezoneContext)
  const teamId = context.get(teamContext)

  const periodParam = Number(url.searchParams.get('period'))
  const periodMonths = VALID_PERIODS.includes(
    periodParam as (typeof VALID_PERIODS)[number],
  )
    ? periodParam
    : DEFAULT_PERIOD

  const metricMode: MetricMode =
    url.searchParams.get('metric') === 'average' ? 'average' : 'median'

  const repositories = await listReleaseRepositories(organization.id, teamId)
  const repositoryParam = url.searchParams.get('repository')
  const repositoryId = repositories.some((r) => r.id === repositoryParam)
    ? repositoryParam
    : null

  const query = {
    organizationId: organization.id,
    sinceDate: calcSinceDate(periodMonths, timezone),
    teamId,
    repositoryId,
  }
  const filter = await loadPrFilterState(url, organization.id)

  const [rows, hiddenPrs] = await Promise.all([
    getReleasedPrRows(query, filter.normalizedPatterns, filter.prTypes),
    loadHiddenPrSummary(filter, (breakdown) =>
      countReleasedPullRequests(query, breakdown),
    ),
  ])

  return {
    rows,
    timezone,
    periodMonths,
    metricMode,
    repositoryId,
    repositories,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export default function ReleasesPage({
  loaderData: {
    rows,
    timezone,
    periodMonths,
    metricMode,
    repositoryId,
    repositories,
    hiddenPrs,
    isAdmin,
  },
}: Route.ComponentProps) {
  const [, setSearchParams] = useSearchParams()
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const days = useMemo(
    () => groupByReleaseDate(rows, timezone, metricMode),
    [rows, timezone, metricMode],
  )
  const totals = useMemo(
    () => summarizeStages(rows, metricMode),
    [rows, metricMode],
  )
  // 期間やフィルタを変えてその日がなくなったら選択を外す
  const effectiveDate =
    selectedDate !== null && days.some((d) => d.date === selectedDate)
      ? selectedDate
      : null
  const selectedPrs = useMemo(
    () =>
      effectiveDate === null
        ? []
        : releasedPrsOn(rows, effectiveDate, timezone),
    [rows, effectiveDate, timezone],
  )

  const setParam = (key: string, value: string | null) => {
    setSearchParams((prev) => {
      if (value === null) prev.delete(key)
      else prev.set(key, value)
      return prev
    })
  }

  return (
    <Stack gap="6">
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Releases</PageHeaderTitle>
          <PageHeaderDescription>
            Cycle time of released PRs (first commit → release), grouped by
            release date.
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions className="flex flex-wrap">
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
          <Select
            value={repositoryId ?? 'all'}
            onValueChange={(value) =>
              setParam('repository', value === 'all' ? null : value)
            }
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="All repositories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All repositories</SelectItem>
              {repositories.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.owner}/{r.repo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={String(periodMonths)}
            onValueChange={(value) =>
              setParam(
                'period',
                value === String(DEFAULT_PERIOD) ? null : value,
              )
            }
          >
            <SelectTrigger className="w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={metricMode}
            onValueChange={(value) => {
              if (!value) return
              setParam('metric', value === 'median' ? null : value)
            }}
          >
            <ToggleGroupItem value="median">Median</ToggleGroupItem>
            <ToggleGroupItem value="average">Average</ToggleGroupItem>
          </ToggleGroup>
        </PageHeaderActions>
      </PageHeader>

      <ReleaseTrendChart
        days={days}
        mode={metricMode}
        selectedDate={effectiveDate}
        onSelectDate={setSelectedDate}
      />
      <ReleaseTable
        days={days}
        totals={totals}
        mode={metricMode}
        selectedDate={effectiveDate}
        onSelectDate={setSelectedDate}
      />
      {effectiveDate !== null && (
        <ReleasedPrsTable
          date={effectiveDate}
          rows={selectedPrs}
          onClear={() => setSelectedDate(null)}
        />
      )}
    </Stack>
  )
}
