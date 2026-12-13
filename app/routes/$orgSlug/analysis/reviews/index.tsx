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
import { calcSinceDate } from '~/app/libs/date-utils'
import { durationUnitFor } from '~/app/libs/format-duration'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadPrScope,
  prScopeCacheKey,
} from '~/app/services/pr-query/scope.server'
import { loadHiddenPrSummary } from '~/app/services/pr-title-filter/filter-state.server'
import {
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { getOrgCachedData } from '~/app/services/cache.server'
import { PRSizeChart } from './+components/pr-size-chart'
import { QueueTrendChart } from './+components/queue-trend-chart'
import { WipCycleChart } from './+components/wip-cycle-chart'
import {
  aggregatePRSize,
  aggregateWeeklyQueueTrend,
  aggregateWipCycle,
  computeWipCounts,
  computeWipLabels,
} from './+functions/aggregate'
import {
  countWipCyclePullRequests,
  getPRSizeDistribution,
  getQueueHistoryRawData,
  getWipCycleRawData,
} from './+functions/queries.server'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'
import { periodLabel } from '~/app/libs/period-label'

export const handle = {
  breadcrumb: () => ({ label: 'Review Bottleneck' }),
}

const PERIOD_OPTIONS = [
  { value: '1', months: 1 },
  { value: '3', months: 3 },
  { value: '6', months: 6 },
  { value: '12', months: 12 },
  { value: 'all', months: 'all' },
] as const

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const timezone = context.get(timezoneContext)

  const teamParam = context.get(teamContext)
  const periodParam = url.searchParams.get('period')
  const VALID_PERIODS = [1, 3, 6, 12]
  const periodMonths =
    periodParam === 'all'
      ? 'all'
      : VALID_PERIODS.includes(Number(periodParam))
        ? Number(periodParam)
        : 3

  const sinceDate = calcSinceDate(periodMonths, timezone)

  const scope = await loadPrScope(url, organization.id, teamParam)

  const cacheKey = `reviews:${periodMonths}:${prScopeCacheKey(scope)}`
  const FIVE_MINUTES = 5 * 60 * 1000

  const [[queueHistoryRaw, wipCycleRaw, prSizesRaw], hiddenPrs] =
    await Promise.all([
      getOrgCachedData(
        organization.id,
        cacheKey,
        () =>
          Promise.all([
            getQueueHistoryRawData(scope, sinceDate),
            getWipCycleRawData(scope, sinceDate),
            getPRSizeDistribution(scope, sinceDate),
          ]),
        FIVE_MINUTES,
      ),
      loadHiddenPrSummary(scope.filter, (breakdown) =>
        countWipCyclePullRequests(scope, sinceDate, breakdown),
      ),
    ])

  return {
    queueHistoryRaw,
    wipCycleRaw,
    prSizesRaw,
    sinceDate,
    periodMonths,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export const clientLoader = async ({
  serverLoader,
}: Route.ClientLoaderArgs) => {
  const {
    queueHistoryRaw,
    wipCycleRaw,
    prSizesRaw,
    sinceDate,
    periodMonths,
    hiddenPrs,
    isAdmin,
  } = await serverLoader()

  const wipCounts = computeWipCounts(wipCycleRaw)
  const unit = durationUnitFor(
    [...wipCycleRaw, ...prSizesRaw].map((r) => r.reviewTime),
  )

  return {
    queueTrend: aggregateWeeklyQueueTrend(
      queueHistoryRaw.filter(
        (r): r is typeof r & { requestedAt: string } => r.requestedAt !== null,
      ),
      sinceDate,
    ),
    wipCycle: aggregateWipCycle(wipCycleRaw, unit, wipCounts),
    wipCycleLabeled: computeWipLabels(wipCycleRaw, wipCounts),
    prSizes: aggregatePRSize(prSizesRaw, unit),
    prSizesRaw,
    unit,
    periodMonths,
    hiddenPrs,
    isAdmin,
  }
}
clientLoader.hydrate = true as const

export function HydrateFallback() {
  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Review Bottleneck</PageHeaderTitle>
          <PageHeaderDescription>{m.loading()}</PageHeaderDescription>
        </PageHeaderHeading>
      </PageHeader>
    </Stack>
  )
}

export default function ReviewsPage({
  loaderData: {
    queueTrend,
    wipCycle,
    wipCycleLabeled,
    prSizes,
    prSizesRaw,
    unit,
    periodMonths,
    hiddenPrs,
    isAdmin,
  },
}: Route.ComponentProps) {
  const [, setSearchParams] = useSearchParams()

  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Review Bottleneck</PageHeaderTitle>
          <PageHeaderDescription>
            {m.rv_description()} {m.analysis_basis_calendar()}
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions>
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
          <Select
            value={String(periodMonths)}
            onValueChange={(value) => {
              setSearchParams((prev) => {
                prev.set('period', value)
                return prev
              })
            }}
          >
            <SelectTrigger
              className="w-[130px]"
              aria-label={m.period_select_label()}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {periodLabel(opt.months)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PageHeaderActions>
      </PageHeader>

      <div className="space-y-6">
        <QueueTrendChart data={queueTrend} />
        <WipCycleChart data={wipCycle} rawData={wipCycleLabeled} unit={unit} />
        <PRSizeChart data={prSizes} rawData={prSizesRaw} unit={unit} />
      </div>
    </Stack>
  )
}
