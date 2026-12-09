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
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadHiddenPrSummary,
  filterCacheKeySuffix,
  loadPrFilterState,
} from '~/app/services/pr-title-filter.server'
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

  const filter = await loadPrFilterState(url, organization.id)

  const cacheKey = `reviews:${teamParam ?? 'all'}:${periodMonths}:${filterCacheKeySuffix(filter)}`
  const FIVE_MINUTES = 5 * 60 * 1000

  const [[queueHistoryRaw, wipCycleRaw, prSizesRaw], hiddenPrs] =
    await Promise.all([
      getOrgCachedData(
        organization.id,
        cacheKey,
        () =>
          Promise.all([
            getQueueHistoryRawData(
              organization.id,
              sinceDate,
              teamParam,
              filter.normalizedPatterns,
              filter.prTypes,
            ),
            getWipCycleRawData(
              organization.id,
              sinceDate,
              teamParam,
              filter.normalizedPatterns,
              filter.prTypes,
            ),
            getPRSizeDistribution(
              organization.id,
              sinceDate,
              teamParam,
              filter.normalizedPatterns,
              filter.prTypes,
            ),
          ]),
        FIVE_MINUTES,
      ),
      loadHiddenPrSummary(filter, (breakdown) =>
        countWipCyclePullRequests(
          organization.id,
          sinceDate,
          teamParam,
          breakdown,
        ),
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

  return {
    queueTrend: aggregateWeeklyQueueTrend(
      queueHistoryRaw.filter(
        (r): r is typeof r & { requestedAt: string } => r.requestedAt !== null,
      ),
      sinceDate,
    ),
    wipCycle: aggregateWipCycle(wipCycleRaw, wipCounts),
    wipCycleLabeled: computeWipLabels(wipCycleRaw, wipCounts),
    prSizes: aggregatePRSize(prSizesRaw),
    prSizesRaw,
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
          <PageHeaderDescription>{m.rv_description()}</PageHeaderDescription>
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
            <SelectTrigger className="w-[130px]">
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
        <WipCycleChart data={wipCycle} rawData={wipCycleLabeled} />
        <PRSizeChart data={prSizes} rawData={prSizesRaw} />
      </div>
    </Stack>
  )
}
