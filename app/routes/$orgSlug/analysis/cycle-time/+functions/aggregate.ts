import { formatDuration, type DurationUnit } from '~/app/libs/format-duration'
import { startOfWeekMonday } from '~/app/libs/date-utils'
import { formatDate } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { average, median, percentile } from '~/app/libs/stats'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

export type MetricMode = 'median' | 'average'

export type CycleStage = 'coding' | 'pickup' | 'review' | 'deploy'

/**
 * どこまでをサイクルタイムとして測るか。
 * - merge: first commit → merge。PR は merge 日で期間・週に振り分ける
 * - release: first commit → release。PR は release 日で振り分ける
 */
export type Basis = 'merge' | 'release'

export const BASIS_STAGES: Record<Basis, readonly CycleStage[]> = {
  merge: ['coding', 'pickup', 'review'],
  release: ['coding', 'pickup', 'review', 'deploy'],
}

export interface CycleTimeRawRow {
  repositoryId: string
  repo: string
  number: number
  title: string
  url: string
  author: string
  authorDisplayName: string | null
  state: 'open' | 'closed' | 'merged'
  pullRequestCreatedAt: string
  mergedAt: string | null
  releasedAt: string | null
  codingTime: number | null
  pickupTime: number | null
  reviewTime: number | null
  deployTime: number | null
  /** crawl が保存した first commit → release の日数 */
  totalTime: number | null
}

const STAGE_KEY: Record<
  CycleStage,
  'codingTime' | 'pickupTime' | 'reviewTime' | 'deployTime'
> = {
  coding: 'codingTime',
  pickup: 'pickupTime',
  review: 'reviewTime',
  deploy: 'deployTime',
}

export function eventAtOf(row: CycleTimeRawRow, basis: Basis): string | null {
  return basis === 'merge' ? row.mergedAt : row.releasedAt
}

/** 組織のタイムゾーンでの基準日 (YYYY-MM-DD) */
export function eventDateOf(
  row: CycleTimeRawRow,
  timezone: string,
  basis: Basis,
): string | null {
  const at = eventAtOf(row, basis)
  return at === null ? null : dayjs.utc(at).tz(timezone).format('YYYY-MM-DD')
}

/** 基準日が属する週の月曜日 (YYYY-MM-DD) */
export function eventWeekOf(
  row: CycleTimeRawRow,
  timezone: string,
  basis: Basis,
): string | null {
  const at = eventAtOf(row, basis)
  if (at === null) return null
  return startOfWeekMonday(dayjs.utc(at).tz(timezone)).format('YYYY-MM-DD')
}

export function filterRowsByWeek(
  rows: CycleTimeRawRow[],
  weekStart: string,
  timezone: string,
  basis: Basis = 'merge',
): CycleTimeRawRow[] {
  return rows.filter((row) => eventWeekOf(row, timezone, basis) === weekStart)
}

function aggregateValue(values: number[], mode: MetricMode): number | null {
  return mode === 'median' ? median(values) : average(values)
}

type StageValues = Record<CycleStage, number[]>

function partitionStageValues(
  rows: CycleTimeRawRow[],
  basis: Basis,
): StageValues {
  const out: StageValues = { coding: [], pickup: [], review: [], deploy: [] }
  for (const r of rows) {
    for (const stage of BASIS_STAGES[basis]) {
      const v = r[STAGE_KEY[stage]]
      if (v !== null) out[stage].push(v)
    }
  }
  return out
}

function aggregateStages(
  buckets: StageValues,
  mode: MetricMode,
): Record<CycleStage, number | null> {
  return {
    coding: aggregateValue(buckets.coding, mode),
    pickup: aggregateValue(buckets.pickup, mode),
    review: aggregateValue(buckets.review, mode),
    deploy: aggregateValue(buckets.deploy, mode),
  }
}

/**
 * PR 1 件の total。merge 基準は coding + pickup + review (null は 0 扱い、
 * すべて null なら null)。release 基準は crawl が保存した totalTime。
 */
export function rowTotal(row: CycleTimeRawRow, basis: Basis): number | null {
  if (basis === 'release') return row.totalTime
  if (
    row.codingTime === null &&
    row.pickupTime === null &&
    row.reviewTime === null
  ) {
    return null
  }
  return (row.codingTime ?? 0) + (row.pickupTime ?? 0) + (row.reviewTime ?? 0)
}

function nonNullTotals(rows: CycleTimeRawRow[], basis: Basis): number[] {
  const out: number[] = []
  for (const r of rows) {
    const t = rowTotal(r, basis)
    if (t !== null) out.push(t)
  }
  return out
}

function bottleneckStage(
  row: CycleTimeRawRow,
  basis: Basis,
): CycleStage | null {
  let best: CycleStage | null = null
  let bestVal = -Infinity
  for (const s of BASIS_STAGES[basis]) {
    const v = row[STAGE_KEY[s]]
    if (v === null) continue
    if (v > bestVal) {
      bestVal = v
      best = s
    }
  }
  return best
}

export interface CycleTimeDelta {
  /** Current value - previous value. null if either side is null. */
  diff: number | null
  /** Relative change (current/previous - 1). null if previous is null/0. */
  pct: number | null
}

export interface CycleTimeKpi {
  total: number | null
  prCount: number
  focusStage: CycleStage
  focus: number | null
  totalDelta: CycleTimeDelta
  prCountDelta: CycleTimeDelta
  focusDelta: CycleTimeDelta
}

const NO_DELTA: CycleTimeDelta = { diff: null, pct: null }

function makeDelta(
  current: number | null,
  prev: number | null,
): CycleTimeDelta {
  if (current === null || prev === null) return NO_DELTA
  const diff = current - prev
  const pct = prev === 0 ? null : current / prev - 1
  return { diff, pct }
}

export const KPI_FOCUS_STAGE: Record<Basis, CycleStage> = {
  merge: 'review',
  release: 'deploy',
}

/**
 * KPI。`prevRows` が null のとき (週やリリース日で絞り込んでいて前期間と
 * 比べられないとき) と、前期間に PR が無いときは差分をすべて null にする。
 */
export function computeKpi(
  rows: CycleTimeRawRow[],
  prevRows: CycleTimeRawRow[] | null,
  mode: MetricMode,
  basis: Basis = 'merge',
): CycleTimeKpi {
  const focusStage = KPI_FOCUS_STAGE[basis]
  const cur = aggregateStages(partitionStageValues(rows, basis), mode)
  const total = aggregateValue(nonNullTotals(rows, basis), mode)

  if (prevRows === null || prevRows.length === 0) {
    return {
      total,
      prCount: rows.length,
      focusStage,
      focus: cur[focusStage],
      totalDelta: NO_DELTA,
      prCountDelta: NO_DELTA,
      focusDelta: NO_DELTA,
    }
  }

  const prev = aggregateStages(partitionStageValues(prevRows, basis), mode)
  const prevTotal = aggregateValue(nonNullTotals(prevRows, basis), mode)
  return {
    total,
    prCount: rows.length,
    focusStage,
    focus: cur[focusStage],
    totalDelta: makeDelta(total, prevTotal),
    prCountDelta: makeDelta(rows.length, prevRows.length),
    focusDelta: makeDelta(cur[focusStage], prev[focusStage]),
  }
}

export interface WeeklyTrendPoint {
  weekStart: string
  weekLabel: string
  /** The week runs past the end of the period, so its count is not final */
  inProgress: boolean
  prCount: number
  coding: number | null
  pickup: number | null
  review: number | null
  deploy: number | null
}

export function computeWeeklyTrend(
  rows: CycleTimeRawRow[],
  sinceDate: string,
  untilDate: string,
  timezone: string,
  mode: MetricMode,
  basis: Basis = 'merge',
): WeeklyTrendPoint[] {
  const since = dayjs.utc(sinceDate).tz(timezone)
  const until = dayjs.utc(untilDate).tz(timezone)
  if (!since.isBefore(until)) return []

  const firstMonday = startOfWeekMonday(since)
  const lastMonday = startOfWeekMonday(until.subtract(1, 'millisecond'))

  const weekKeys: string[] = []
  const buckets = new Map<string, CycleTimeRawRow[]>()
  let cursor = firstMonday
  while (cursor.isBefore(lastMonday) || cursor.isSame(lastMonday, 'day')) {
    const key = cursor.format('YYYY-MM-DD')
    weekKeys.push(key)
    buckets.set(key, [])
    cursor = cursor.add(7, 'day')
  }

  for (const row of rows) {
    const key = eventWeekOf(row, timezone, basis)
    if (key === null) continue
    buckets.get(key)?.push(row)
  }

  return weekKeys.map((key) => {
    const bucket = buckets.get(key) ?? []
    const stages = aggregateStages(partitionStageValues(bucket, basis), mode)
    return {
      weekStart: key,
      weekLabel: formatDate(dayjs(key), 'monthDay', getLocale()),
      inProgress: dayjs.tz(key, timezone).add(7, 'day').isAfter(until),
      prCount: bucket.length,
      ...stages,
    }
  })
}

export interface BottleneckMixSlice {
  stage: CycleStage
  value: number
  ratio: number
}

export interface BottleneckMix {
  slices: BottleneckMixSlice[]
  sum: number
}

export function computeBottleneckMix(
  rows: CycleTimeRawRow[],
  mode: MetricMode,
  basis: Basis = 'merge',
): BottleneckMix {
  const stages = aggregateStages(partitionStageValues(rows, basis), mode)
  const values = BASIS_STAGES[basis].map((stage) => ({
    stage,
    value: stages[stage] ?? 0,
  }))
  const sum = values.reduce((s, v) => s + v.value, 0)
  return {
    slices: values.map(({ stage, value }) => ({
      stage,
      value,
      ratio: sum > 0 ? value / sum : 0,
    })),
    sum,
  }
}

const DOMINANT_THRESHOLD = 0.3

/**
 * The stage that takes the largest share of the time shown, or null when
 * there is no data or no stage reaches DOMINANT_THRESHOLD. The screen
 * highlights this stage, so the bottleneck is whatever the data says it is
 * (it differs between teams and over time), never a fixed stage.
 */
export function dominantStage(mix: BottleneckMix): CycleStage | null {
  if (mix.sum <= 0) return null
  let best: BottleneckMixSlice | null = null
  for (const slice of mix.slices) {
    if (best === null || slice.ratio > best.ratio) best = slice
  }
  return best !== null && best.ratio >= DOMINANT_THRESHOLD ? best.stage : null
}
const STAGE_IMPROVEMENT_THRESHOLD = 0.85

const STAGE_LABEL_NICE: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
  deploy: 'Deploy',
}

function formatPct(p: number): string {
  const sign = p >= 0 ? '+' : ''
  return `${sign}${(p * 100).toFixed(0)}%`
}

const INSIGHT_SHARE_BY_DIRECTION = {
  up: m.ct_insight_share_up,
  down: m.ct_insight_share_down,
  steady: m.ct_insight_share_steady,
} as const

function directionVsPrev(
  current: number,
  prev: number | null,
): 'up' | 'down' | 'steady' {
  if (prev === null) return 'steady'
  if (current < prev) return 'down'
  if (current > prev) return 'up'
  return 'steady'
}

/**
 * 自動で出す気づき。`previous` が null のとき (前期間と比べられないとき) は
 * 最大の段階だけを述べる。
 */
export function computeInsights(args: {
  current: CycleTimeRawRow[]
  previous: CycleTimeRawRow[] | null
  mix: BottleneckMix
  prevMix: BottleneckMix | null
  mode: MetricMode
  basis?: Basis
  /** The unit the rest of the screen writes durations in */
  unit: DurationUnit
}): string[] {
  const { current, previous, mix, prevMix, mode, basis = 'merge', unit } = args
  const insights: string[] = []

  if (current.length === 0) return insights

  const ranked = [...mix.slices].sort((a, b) => b.ratio - a.ratio)
  const dominant = ranked[0]

  if (previous === null || prevMix === null) {
    if (dominant && dominant.ratio > 0) {
      insights.push(
        m.ct_insight_share({
          stage: STAGE_LABEL_NICE[dominant.stage],
          pct: `${(dominant.ratio * 100).toFixed(0)}%`,
        }),
      )
    }
    return insights
  }

  const curStages = aggregateStages(partitionStageValues(current, basis), mode)
  const prevStages = aggregateStages(
    partitionStageValues(previous, basis),
    mode,
  )

  if (dominant && dominant.ratio >= DOMINANT_THRESHOLD) {
    const stageLabel = STAGE_LABEL_NICE[dominant.stage]
    const pctText = `${(dominant.ratio * 100).toFixed(0)}%`
    const cur = curStages[dominant.stage]
    const prv = prevStages[dominant.stage]
    if (cur !== null && prv !== null && prv > 0) {
      const diff = cur - prv
      const pctDelta = cur / prv - 1
      if (diff > 0) {
        insights.push(
          m.ct_insight_driver_up({
            stage: stageLabel,
            pct: pctText,
            diff: formatDuration(diff, unit),
            delta: formatPct(pctDelta),
          }),
        )
      } else if (diff < 0) {
        insights.push(
          m.ct_insight_driver_down({
            stage: stageLabel,
            pct: pctText,
            diff: formatDuration(Math.abs(diff), unit),
            delta: formatPct(pctDelta),
          }),
        )
      } else {
        insights.push(m.ct_insight_driver({ stage: stageLabel, pct: pctText }))
      }
    } else {
      insights.push(m.ct_insight_driver({ stage: stageLabel, pct: pctText }))
    }
  }

  for (const stage of BASIS_STAGES[basis]) {
    if (dominant && stage === dominant.stage) continue
    const cur = curStages[stage]
    const prv = prevStages[stage]
    if (cur === null || prv === null || prv <= 0) continue
    if (cur < prv * STAGE_IMPROVEMENT_THRESHOLD) {
      const pctDelta = cur / prv - 1
      const stageLabel = STAGE_LABEL_NICE[stage]
      insights.push(
        m.ct_insight_improved({
          stage: stageLabel,
          value: formatDuration(cur, unit),
          delta: formatPct(pctDelta),
        }),
      )
      break
    }
  }

  if (insights.length === 0 && dominant && dominant.ratio > 0) {
    const prevSlice = prevMix.slices.find((s) => s.stage === dominant.stage)
    const direction = directionVsPrev(dominant.value, prevSlice?.value ?? null)
    insights.push(
      INSIGHT_SHARE_BY_DIRECTION[direction]({
        stage: STAGE_LABEL_NICE[dominant.stage],
        pct: `${(dominant.ratio * 100).toFixed(0)}%`,
      }),
    )
  }

  return insights.slice(0, 3)
}

export interface StageRatio {
  stage: CycleStage
  ratio: number
}

export interface AuthorRow {
  author: string
  displayName: string
  prCount: number
  composition: StageRatio[]
  /** 区間ごとの代表値 (median / average)。値が 1 件もない区間は null */
  stages: Record<CycleStage, number | null>
  total: number | null
  mainDriver: CycleStage | null
  reviewP75: number | null
  changeVsPrev: CycleTimeDelta
}

function authorDisplay(row: CycleTimeRawRow): string {
  return row.authorDisplayName?.trim() || row.author
}

function groupByAuthor(
  rows: CycleTimeRawRow[],
): Map<string, CycleTimeRawRow[]> {
  const groups = new Map<string, CycleTimeRawRow[]>()
  for (const r of rows) {
    const key = r.author.toLowerCase()
    const list = groups.get(key)
    if (list) list.push(r)
    else groups.set(key, [r])
  }
  return groups
}

/** `prevRows` が null なら前期間との差分 (changeVsPrev) を出さない */
export function computeAuthorRows(
  rows: CycleTimeRawRow[],
  prevRows: CycleTimeRawRow[] | null,
  mode: MetricMode,
  basis: Basis = 'merge',
): AuthorRow[] {
  const groupCurrent = groupByAuthor(rows)
  const groupPrev = prevRows === null ? null : groupByAuthor(prevRows)

  const out: AuthorRow[] = []
  for (const [authorKey, authorRows] of groupCurrent) {
    const buckets = partitionStageValues(authorRows, basis)
    const stages = aggregateStages(buckets, mode)
    const stageValues = BASIS_STAGES[basis].map((stage) => ({
      stage,
      value: stages[stage] ?? 0,
    }))
    const sum = stageValues.reduce((s, v) => s + v.value, 0)

    let mainDriver: CycleStage | null = null
    let mainDriverValue = -Infinity
    const composition: StageRatio[] = []
    for (const sv of stageValues) {
      composition.push({
        stage: sv.stage,
        ratio: sum > 0 ? sv.value / sum : 0,
      })
      if (sv.value > 0 && sv.value > mainDriverValue) {
        mainDriverValue = sv.value
        mainDriver = sv.stage
      }
    }

    const total = aggregateValue(nonNullTotals(authorRows, basis), mode)
    const reviewP75 = percentile(buckets.review, 0.75)

    const changeVsPrev =
      groupPrev === null
        ? NO_DELTA
        : makeDelta(
            total,
            aggregateValue(
              nonNullTotals(groupPrev.get(authorKey) ?? [], basis),
              mode,
            ),
          )

    out.push({
      author: authorRows[0].author,
      displayName: authorDisplay(authorRows[0]),
      prCount: authorRows.length,
      composition,
      stages,
      total,
      mainDriver,
      reviewP75,
      changeVsPrev,
    })
  }

  out.sort((a, b) => {
    if (b.prCount !== a.prCount) return b.prCount - a.prCount
    return a.displayName.localeCompare(b.displayName)
  })

  return out
}

export interface StageSummary {
  prCount: number
  stages: Record<CycleStage, number | null>
  total: number | null
}

/**
 * 表の総計行など、PR の集合全体の代表値。グループごとの値を平均し直すのではなく、
 * 対象の PR 全体から区間ごとの代表値を出す。
 */
export function computeAuthorTotals(
  rows: CycleTimeRawRow[],
  mode: MetricMode,
  basis: Basis = 'merge',
): StageSummary {
  return {
    prCount: rows.length,
    stages: aggregateStages(partitionStageValues(rows, basis), mode),
    total: aggregateValue(nonNullTotals(rows, basis), mode),
  }
}

export interface ReleaseDayRow extends StageSummary {
  /** YYYY-MM-DD (組織のタイムゾーン) */
  date: string
}

/** リリース日ごとに集計する。新しい日付が先 */
export function computeReleaseDays(
  rows: CycleTimeRawRow[],
  timezone: string,
  mode: MetricMode,
): ReleaseDayRow[] {
  const byDate = new Map<string, CycleTimeRawRow[]>()
  for (const row of rows) {
    const date = eventDateOf(row, timezone, 'release')
    if (date === null) continue
    const list = byDate.get(date)
    if (list) list.push(row)
    else byDate.set(date, [row])
  }
  return [...byDate.entries()]
    .map(([date, list]) => ({
      date,
      ...computeAuthorTotals(list, mode, 'release'),
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export interface PrRow {
  repositoryId: string
  repo: string
  number: number
  title: string
  url: string
  author: string
  authorDisplayName: string | null
  state: 'open' | 'closed' | 'merged'
  /** merge 基準は first commit → merge、release 基準は first commit → release */
  totalTime: number
  codingTime: number | null
  pickupTime: number | null
  reviewTime: number | null
  deployTime: number | null
  bottleneck: CycleStage | null
  /** 基準日時 (merge 基準なら mergedAt、release 基準なら releasedAt) */
  eventAt: string
}

/**
 * PR 一覧。total の降順で返す。基準日時か total のない PR は除く。
 */
export function computePrRows(
  rows: CycleTimeRawRow[],
  basis: Basis = 'merge',
): PrRow[] {
  const out: PrRow[] = []
  for (const r of rows) {
    const eventAt = eventAtOf(r, basis)
    if (eventAt === null) continue
    const total = rowTotal(r, basis)
    if (total === null) continue
    out.push({
      repositoryId: r.repositoryId,
      repo: r.repo,
      number: r.number,
      title: r.title,
      url: r.url,
      author: r.author,
      authorDisplayName: r.authorDisplayName,
      state: r.state,
      totalTime: total,
      codingTime: r.codingTime,
      pickupTime: r.pickupTime,
      reviewTime: r.reviewTime,
      deployTime: basis === 'release' ? r.deployTime : null,
      bottleneck: bottleneckStage(r, basis),
      eventAt,
    })
  }
  return out.sort((a, b) => b.totalTime - a.totalTime)
}

export type PrSortKey = 'total' | CycleStage | 'date'
export type SortDirection = 'asc' | 'desc'

const PR_SORT_VALUE: Record<PrSortKey, (row: PrRow) => number | string | null> =
  {
    total: (r) => r.totalTime,
    coding: (r) => r.codingTime,
    pickup: (r) => r.pickupTime,
    review: (r) => r.reviewTime,
    deploy: (r) => r.deployTime,
    date: (r) => r.eventAt,
  }

/**
 * PR 一覧の並べ替え。値のない区間 (null) は向きにかかわらず末尾に置く。
 * 同じ値のときは元の順 (total の降順) を保つ。
 */
export function sortPrRows(
  rows: readonly PrRow[],
  key: PrSortKey,
  direction: SortDirection,
): PrRow[] {
  const valueOf = PR_SORT_VALUE[key]
  const sign = direction === 'asc' ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, value: valueOf(row) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index
      if (a.value === null) return 1
      if (b.value === null) return -1
      if (a.value < b.value) return -sign
      if (a.value > b.value) return sign
      return a.index - b.index
    })
    .map((d) => d.row)
}
