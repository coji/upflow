import { useMemo } from 'react'
import { type ShouldRevalidateFunction, useSearchParams } from 'react-router'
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
import { formatDate, formatDateRange } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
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
import { BottleneckMixCard } from './+components/bottleneck-mix-card'
import { ByAuthorTable } from './+components/by-author-table'
import { FilterBar, type FilterChip } from './+components/filter-bar'
import { InsightsCard } from './+components/insights-card'
import { KpiCards } from './+components/kpi-cards'
import { PrTable } from './+components/pr-table'
import { ReleaseTable } from './+components/release-table'
import { basisCopy, stageFocusStyle } from './+components/stage-config'
import { WeeklyTrendChart } from './+components/weekly-trend-chart'
import {
  computeAuthorRows,
  computeAuthorTotals,
  computeBottleneckMix,
  dominantStage,
  computeInsights,
  computeKpi,
  computePrRows,
  computeReleaseDays,
  computeWeeklyTrend,
  rowTotal,
  type Basis,
  type MetricMode,
} from './+functions/aggregate'
import {
  applyCrossFilter,
  type CrossFilterKey,
  isComparableToPrevious,
  isCrossFilterOnlyChange,
  parseBasis,
  parseCrossFilter,
} from './+functions/cross-filter'
import {
  countCycleTimePullRequests,
  getCycleTimeRawData,
  listCycleTimeReleaseStreams,
  listCycleTimeRepositories,
} from './+functions/queries.server'
import type { Route } from './+types/index'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'
import { periodLabel } from '~/app/libs/period-label'

export const handle = {
  breadcrumb: (data?: { basis?: Basis }) => ({
    label: basisCopy(data?.basis ?? 'merge').title,
  }),
}

const PERIOD_OPTIONS = [
  { value: '1', months: 1 },
  { value: '3', months: 3 },
  { value: '6', months: 6 },
  { value: '12', months: 12 },
] as const

const VALID_PERIODS = [1, 3, 6, 12] as const

const VALID_METRICS: readonly MetricMode[] = ['median', 'average'] as const

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const timezone = context.get(timezoneContext)
  const teamParam = context.get(teamContext)

  const periodParam = url.searchParams.get('period')
  const periodMonths = VALID_PERIODS.includes(
    Number(periodParam) as (typeof VALID_PERIODS)[number],
  )
    ? Number(periodParam)
    : 3

  const metricParam = url.searchParams.get('metric')
  const metricMode: MetricMode = VALID_METRICS.includes(
    metricParam as MetricMode,
  )
    ? (metricParam as MetricMode)
    : 'median'

  const basis = parseBasis(url.searchParams.get('basis'))

  const repositoryParamRaw = url.searchParams.get('repository')
  const repositoryParam =
    repositoryParamRaw && repositoryParamRaw.length > 0
      ? repositoryParamRaw
      : null

  const sinceDate = calcSinceDate(periodMonths, timezone)
  const prevSinceDate = calcSinceDate(periodMonths * 2, timezone)
  const now = dayjs.utc().toISOString()

  const scope = await loadPrScope(url, organization.id, teamParam)

  const repositories = await listCycleTimeRepositories(
    organization.id,
    teamParam,
  )

  const repositoryId = repositories.some((r) => r.id === repositoryParam)
    ? repositoryParam
    : null

  const releaseStreams = await listCycleTimeReleaseStreams(
    organization.id,
    repositoryId,
  )
  const streamParam = url.searchParams.get('stream')
  const releaseStreamId = releaseStreams.some((s) => s.id === streamParam)
    ? streamParam
    : null

  const query = { basis, repositoryId, releaseStreamId }
  const cacheKey = `cycle-time:${basis}:${repositoryId ?? 'all'}:${releaseStreamId ?? 'all'}:${periodMonths}:${prScopeCacheKey(scope)}`
  const FIVE_MINUTES = 5 * 60 * 1000

  const [[currentRows, previousRows], hiddenPrs] = await Promise.all([
    getOrgCachedData(
      organization.id,
      cacheKey,
      () =>
        Promise.all([
          getCycleTimeRawData(scope, { ...query, sinceDate, untilDate: null }),
          getCycleTimeRawData(scope, {
            ...query,
            sinceDate: prevSinceDate,
            untilDate: sinceDate,
          }),
        ]),
      FIVE_MINUTES,
    ),
    loadHiddenPrSummary(scope.filter, (breakdown) =>
      countCycleTimePullRequests(
        scope,
        { ...query, sinceDate, untilDate: null },
        breakdown,
      ),
    ),
  ])

  return {
    currentRows,
    previousRows,
    sinceDate,
    untilDate: now,
    timezone,
    periodMonths,
    metricMode,
    basis,
    repositoryId,
    repositories,
    releaseStreamId,
    releaseStreams,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}) => {
  if (formMethod && formMethod !== 'GET') return defaultShouldRevalidate
  if (isCrossFilterOnlyChange(currentUrl, nextUrl)) return false
  return defaultShouldRevalidate
}

function formatDay(date: string): string {
  return formatDate(dayjs(date), 'monthDay', getLocale())
}

export default function CycleTimePage({
  loaderData: {
    currentRows,
    previousRows,
    sinceDate,
    untilDate,
    timezone,
    periodMonths,
    metricMode,
    basis,
    repositoryId,
    repositories,
    releaseStreamId,
    releaseStreams,
    hiddenPrs,
    isAdmin,
  },
}: Route.ComponentProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = useMemo(
    () => parseCrossFilter(searchParams, basis),
    [searchParams, basis],
  )
  const copy = basisCopy(basis)

  const period = periodLabel(periodMonths)

  const setParams = (updates: Record<string, string | null>) => {
    setSearchParams(
      (prev) => {
        for (const [key, value] of Object.entries(updates)) {
          if (value === null) prev.delete(key)
          else prev.set(key, value)
        }
        return prev
      },
      { preventScrollReset: true },
    )
  }
  const setFilter = (key: CrossFilterKey, value: string | null) =>
    setParams({ [key]: value })

  const view = useMemo(() => {
    // Every PR in the period, filtered or not, so the unit stays put while
    // the viewer clicks through weeks and authors.
    const unit = durationUnitFor(currentRows.map((r) => rowTotal(r, basis)))
    const filtered = applyCrossFilter(currentRows, filter, timezone, basis)
    const comparable = isComparableToPrevious(filter)
    const prevFiltered = comparable
      ? applyCrossFilter(previousRows, filter, timezone, basis)
      : null
    const mix = computeBottleneckMix(filtered, metricMode, basis)
    const prevMix =
      prevFiltered === null
        ? null
        : computeBottleneckMix(prevFiltered, metricMode, basis)
    const exceptAuthor = applyCrossFilter(
      currentRows,
      filter,
      timezone,
      basis,
      'author',
    )
    const exceptRelease = applyCrossFilter(
      currentRows,
      filter,
      timezone,
      basis,
      'release',
    )
    return {
      unit,
      filtered,
      comparable,
      hasPrevious: prevFiltered !== null && prevFiltered.length > 0,
      kpi: computeKpi(filtered, prevFiltered, metricMode, basis),
      weekly: computeWeeklyTrend(
        applyCrossFilter(currentRows, filter, timezone, basis, 'week'),
        sinceDate,
        untilDate,
        timezone,
        metricMode,
        basis,
      ),
      mix,
      insights: computeInsights({
        current: filtered,
        previous: prevFiltered,
        mix,
        prevMix,
        mode: metricMode,
        basis,
        unit,
      }),
      authors: computeAuthorRows(
        exceptAuthor,
        comparable ? previousRows : null,
        metricMode,
        basis,
      ),
      authorTotals: computeAuthorTotals(exceptAuthor, metricMode, basis),
      releaseDays:
        basis === 'release'
          ? computeReleaseDays(exceptRelease, timezone, metricMode)
          : [],
      releaseTotals: computeAuthorTotals(exceptRelease, metricMode, basis),
      prs: computePrRows(filtered, basis),
    }
  }, [
    currentRows,
    previousRows,
    sinceDate,
    untilDate,
    timezone,
    metricMode,
    basis,
    filter,
  ])

  const authorName = (login: string) => {
    const key = login.toLowerCase()
    const row = currentRows.find((r) => r.author.toLowerCase() === key)
    return row?.authorDisplayName?.trim() || row?.author || login
  }
  const repository = repositories.find((r) => r.id === repositoryId)

  const chips: FilterChip[] = []
  if (filter.week !== null) {
    const week = filter.week
    chips.push({
      key: 'week',
      kind: copy.weekChipLabel,
      value: formatDateRange(
        dayjs(week),
        dayjs(week).add(6, 'day'),
        getLocale(),
      ),
      onRemove: () => setFilter('week', null),
    })
  }
  if (filter.release !== null) {
    chips.push({
      key: 'release',
      kind: m.ct_chip_release(),
      value: formatDay(filter.release),
      onRemove: () => setFilter('release', null),
    })
  }
  if (filter.author !== null) {
    chips.push({
      key: 'author',
      kind: m.ct_chip_author(),
      value: authorName(filter.author),
      onRemove: () => setFilter('author', null),
    })
  }
  if (repository) {
    chips.push({
      key: 'repository',
      kind: m.ct_chip_repository(),
      value: `${repository.owner}/${repository.repo}`,
      onRemove: () => setParams({ repository: null, stream: null }),
    })
  }
  const releaseStream = releaseStreams.find((s) => s.id === releaseStreamId)
  if (releaseStream) {
    chips.push({
      key: 'stream',
      kind: m.release_stream_filter_label(),
      value: releaseStream.name,
      onRemove: () => setParams({ stream: null }),
    })
  }

  const focusStage = dominantStage(view.mix)

  return (
    <Stack gap="6" style={stageFocusStyle(focusStage)}>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>{copy.title}</PageHeaderTitle>
          <PageHeaderDescription>
            {m.ct_description({ period, span: copy.span })}{' '}
            {m.analysis_basis_calendar()}
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions className="flex flex-wrap">
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
          <Select
            value={repositoryId ?? 'all'}
            onValueChange={(value) =>
              setParams({
                repository: value === 'all' ? null : value,
                stream: null,
              })
            }
          >
            <SelectTrigger
              className="w-[200px]"
              aria-label={m.ct_repository_filter_label()}
            >
              <SelectValue placeholder={m.ct_all_repositories()} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{m.ct_all_repositories()}</SelectItem>
              {repositories.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.owner}/{r.repo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {releaseStreams.length > 0 && (
            <Select
              value={releaseStreamId ?? 'all'}
              onValueChange={(value) =>
                setParams({ stream: value === 'all' ? null : value })
              }
            >
              <SelectTrigger
                className="w-[180px]"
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
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select
            value={String(periodMonths)}
            onValueChange={(value) =>
              setParams({ period: value === '3' ? null : value })
            }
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
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label={m.ct_measure_until()}
            value={basis}
            onValueChange={(value) => {
              if (!value) return
              setParams({
                basis: value === 'merge' ? null : value,
                release: null,
              })
            }}
          >
            <ToggleGroupItem value="merge">
              {m.ct_until_merge()}
            </ToggleGroupItem>
            <ToggleGroupItem value="release">
              {m.ct_until_release()}
            </ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label={m.ct_aggregate_by()}
            value={metricMode}
            onValueChange={(value) => {
              if (!value) return
              setParams({ metric: value === 'median' ? null : value })
            }}
          >
            <ToggleGroupItem value="median">{m.ct_median()}</ToggleGroupItem>
            <ToggleGroupItem value="average">{m.ct_average()}</ToggleGroupItem>
          </ToggleGroup>
        </PageHeaderActions>
      </PageHeader>

      <FilterBar
        chips={chips}
        shownCount={view.filtered.length}
        totalCount={currentRows.length}
        hint={basis === 'release' ? m.ct_hint_release() : m.ct_hint_merge()}
        onClearAll={() =>
          setParams({
            week: null,
            author: null,
            release: null,
            repository: null,
            stream: null,
          })
        }
      />

      <KpiCards
        kpi={view.kpi}
        mode={metricMode}
        unit={view.unit}
        comparison={
          !view.comparable
            ? { none: m.ct_kpi_no_comparison() }
            : view.hasPrevious
              ? { label: m.ct_comparison_previous({ period }) }
              : { none: m.ct_kpi_no_previous_data() }
        }
      />

      <BottleneckMixCard
        mix={view.mix}
        mode={metricMode}
        unit={view.unit}
        focusStage={focusStage}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <WeeklyTrendChart
            weeks={view.weekly}
            mode={metricMode}
            basis={basis}
            unit={view.unit}
            selectedWeek={filter.week}
            onSelectWeek={(week) => setFilter('week', week)}
          />
        </div>
        <div className="min-w-0 space-y-4">
          <InsightsCard insights={view.insights} />
        </div>
      </div>

      {basis === 'release' && (
        <ReleaseTable
          days={view.releaseDays}
          totals={view.releaseTotals}
          mode={metricMode}
          unit={view.unit}
          selectedDate={filter.release}
          onSelectDate={(date) => setFilter('release', date)}
        />
      )}

      <ByAuthorTable
        rows={view.authors}
        totals={view.authorTotals}
        mode={metricMode}
        basis={basis}
        unit={view.unit}
        selectedAuthor={
          view.authors.find(
            (a) => a.author.toLowerCase() === filter.author?.toLowerCase(),
          )?.author ?? null
        }
        onSelectAuthor={(author) => setFilter('author', author)}
      />
      <PrTable
        key={`${basis}:${repositoryId ?? ''}:${releaseStreamId ?? ''}:${filter.week ?? ''}:${filter.author ?? ''}:${filter.release ?? ''}`}
        rows={view.prs}
        basis={basis}
        unit={view.unit}
        selectedAuthor={filter.author}
        selectedRepositoryId={repositoryId}
        onSelectAuthor={(author) => setFilter('author', author)}
        onSelectRepository={(id) => setParams({ repository: id, stream: null })}
      />
    </Stack>
  )
}
