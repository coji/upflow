import { formatDuration } from '~/app/libs/format-duration'
import { startOfWeekMonday } from '~/app/libs/date-utils'
import dayjs from '~/app/libs/dayjs'
import { average, median, percentile } from '~/app/libs/stats'

export type MetricMode = 'median' | 'average'

export type CycleStage = 'coding' | 'pickup' | 'review'

export const STAGES: readonly CycleStage[] = [
  'coding',
  'pickup',
  'review',
] as const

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
  codingTime: number | null
  pickupTime: number | null
  reviewTime: number | null
}

export function filterRowsByWeek(
  rows: CycleTimeRawRow[],
  weekStart: string,
  timezone: string,
): CycleTimeRawRow[] {
  return rows.filter((row) => {
    if (row.mergedAt === null) return false
    const wk = startOfWeekMonday(dayjs.utc(row.mergedAt).tz(timezone))
    return wk.format('YYYY-MM-DD') === weekStart
  })
}

function aggregateValue(values: number[], mode: MetricMode): number | null {
  return mode === 'median' ? median(values) : average(values)
}

type StageValues = Record<CycleStage, number[]>

const STAGE_KEY: Record<
  CycleStage,
  'codingTime' | 'pickupTime' | 'reviewTime'
> = {
  coding: 'codingTime',
  pickup: 'pickupTime',
  review: 'reviewTime',
}

function partitionStageValues(rows: CycleTimeRawRow[]): StageValues {
  const out: StageValues = { coding: [], pickup: [], review: [] }
  for (const r of rows) {
    if (r.codingTime !== null) out.coding.push(r.codingTime)
    if (r.pickupTime !== null) out.pickup.push(r.pickupTime)
    if (r.reviewTime !== null) out.review.push(r.reviewTime)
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
  }
}

function rowMergeTotal(row: CycleTimeRawRow): number | null {
  if (
    row.codingTime === null &&
    row.pickupTime === null &&
    row.reviewTime === null
  ) {
    return null
  }
  return (row.codingTime ?? 0) + (row.pickupTime ?? 0) + (row.reviewTime ?? 0)
}

function nonNullMergeTotals(rows: CycleTimeRawRow[]): number[] {
  const out: number[] = []
  for (const r of rows) {
    const t = rowMergeTotal(r)
    if (t !== null) out.push(t)
  }
  return out
}

function bottleneckStage(row: CycleTimeRawRow): CycleStage | null {
  let best: CycleStage | null = null
  let bestVal = -Infinity
  for (const s of STAGES) {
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
  review: number | null
  prevTotal: number | null
  prevPrCount: number
  prevReview: number | null
  totalDelta: CycleTimeDelta
  prCountDelta: CycleTimeDelta
  reviewDelta: CycleTimeDelta
}

function makeDelta(
  current: number | null,
  prev: number | null,
): CycleTimeDelta {
  if (current === null || prev === null) return { diff: null, pct: null }
  const diff = current - prev
  const pct = prev === 0 ? null : current / prev - 1
  return { diff, pct }
}

export function computeKpi(
  rows: CycleTimeRawRow[],
  prevRows: CycleTimeRawRow[],
  mode: MetricMode,
): CycleTimeKpi {
  const cur = aggregateStages(partitionStageValues(rows), mode)
  const prev = aggregateStages(partitionStageValues(prevRows), mode)
  const total = aggregateValue(nonNullMergeTotals(rows), mode)
  const prevTotal = aggregateValue(nonNullMergeTotals(prevRows), mode)

  return {
    total,
    prCount: rows.length,
    review: cur.review,
    prevTotal,
    prevPrCount: prevRows.length,
    prevReview: prev.review,
    totalDelta: makeDelta(total, prevTotal),
    prCountDelta: makeDelta(rows.length, prevRows.length),
    reviewDelta: makeDelta(cur.review, prev.review),
  }
}

export interface WeeklyTrendPoint {
  weekStart: string
  weekLabel: string
  prCount: number
  coding: number | null
  pickup: number | null
  review: number | null
}

export function computeWeeklyTrend(
  rows: CycleTimeRawRow[],
  sinceDate: string,
  untilDate: string,
  timezone: string,
  mode: MetricMode,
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
    if (row.mergedAt === null) continue
    const wk = startOfWeekMonday(dayjs.utc(row.mergedAt).tz(timezone))
    const key = wk.format('YYYY-MM-DD')
    const bucket = buckets.get(key)
    if (bucket) bucket.push(row)
  }

  return weekKeys.map((key) => {
    const bucket = buckets.get(key) ?? []
    const stages = aggregateStages(partitionStageValues(bucket), mode)
    return {
      weekStart: key,
      weekLabel: dayjs(key).format('MMM D'),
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
): BottleneckMix {
  const stages = aggregateStages(partitionStageValues(rows), mode)
  const values = STAGES.map((stage) => ({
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
const STAGE_IMPROVEMENT_THRESHOLD = 0.85

const STAGE_LABEL_NICE: Record<CycleStage, string> = {
  coding: 'Coding',
  pickup: 'Pickup',
  review: 'Review',
}

function formatPct(p: number): string {
  const sign = p >= 0 ? '+' : ''
  return `${sign}${(p * 100).toFixed(0)}%`
}

function directionVsPrev(
  current: number,
  prev: number | null,
): 'up' | 'down' | 'steady' {
  if (prev === null) return 'steady'
  if (current < prev) return 'down'
  if (current > prev) return 'up'
  return 'steady'
}

export function computeInsights(args: {
  current: CycleTimeRawRow[]
  previous: CycleTimeRawRow[]
  mix: BottleneckMix
  prevMix: BottleneckMix
  mode: MetricMode
}): string[] {
  const { current, previous, mix, prevMix, mode } = args
  const insights: string[] = []

  if (current.length === 0) return insights

  const curStages = aggregateStages(partitionStageValues(current), mode)
  const prevStages = aggregateStages(partitionStageValues(previous), mode)

  const ranked = [...mix.slices].sort((a, b) => b.ratio - a.ratio)
  const dominant = ranked[0]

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
          `${stageLabel} time is the main driver (${pctText}). It increased ${formatDuration(diff)} (${formatPct(pctDelta)}) vs previous period.`,
        )
      } else if (diff < 0) {
        insights.push(
          `${stageLabel} time is the main driver (${pctText}). It decreased ${formatDuration(Math.abs(diff))} (${formatPct(pctDelta)}) but still leads cycle time.`,
        )
      } else {
        insights.push(
          `${stageLabel} time is the main driver (${pctText}) of cycle time in this period.`,
        )
      }
    } else {
      insights.push(
        `${stageLabel} time is the main driver (${pctText}) of cycle time in this period.`,
      )
    }
  }

  for (const stage of STAGES) {
    if (dominant && stage === dominant.stage) continue
    const cur = curStages[stage]
    const prv = prevStages[stage]
    if (cur === null || prv === null || prv <= 0) continue
    if (cur < prv * STAGE_IMPROVEMENT_THRESHOLD) {
      const pctDelta = cur / prv - 1
      const stageLabel = STAGE_LABEL_NICE[stage]
      insights.push(
        `${stageLabel} time improved to ${formatDuration(cur)} (${formatPct(pctDelta)}) vs previous period.`,
      )
      break
    }
  }

  if (insights.length === 0 && dominant && dominant.ratio > 0) {
    const prevSlice = prevMix.slices.find((s) => s.stage === dominant.stage)
    const direction = directionVsPrev(dominant.value, prevSlice?.value ?? null)
    insights.push(
      `${STAGE_LABEL_NICE[dominant.stage]} accounts for ${(dominant.ratio * 100).toFixed(0)}% of cycle time and is ${direction} vs previous period.`,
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

export function computeAuthorRows(
  rows: CycleTimeRawRow[],
  prevRows: CycleTimeRawRow[],
  mode: MetricMode,
): AuthorRow[] {
  const groupCurrent = new Map<string, CycleTimeRawRow[]>()
  for (const r of rows) {
    const key = r.author.toLowerCase()
    const list = groupCurrent.get(key)
    if (list) list.push(r)
    else groupCurrent.set(key, [r])
  }

  const groupPrev = new Map<string, CycleTimeRawRow[]>()
  for (const r of prevRows) {
    const key = r.author.toLowerCase()
    const list = groupPrev.get(key)
    if (list) list.push(r)
    else groupPrev.set(key, [r])
  }

  const out: AuthorRow[] = []
  for (const [authorKey, authorRows] of groupCurrent) {
    const buckets = partitionStageValues(authorRows)
    const stages = aggregateStages(buckets, mode)
    const stageValues = STAGES.map((stage) => ({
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

    const total = aggregateValue(nonNullMergeTotals(authorRows), mode)
    const reviewP75 = percentile(buckets.review, 0.75)

    const prevList = groupPrev.get(authorKey) ?? []
    const prevTotal = aggregateValue(nonNullMergeTotals(prevList), mode)

    out.push({
      author: authorRows[0].author,
      displayName: authorDisplay(authorRows[0]),
      prCount: authorRows.length,
      composition,
      stages,
      total,
      mainDriver,
      reviewP75,
      changeVsPrev: makeDelta(total, prevTotal),
    })
  }

  out.sort((a, b) => {
    if (b.prCount !== a.prCount) return b.prCount - a.prCount
    return a.displayName.localeCompare(b.displayName)
  })

  return out
}

export interface AuthorTotals {
  prCount: number
  stages: Record<CycleStage, number | null>
  total: number | null
}

/**
 * 作成者別の表の総計行。作成者ごとの値を平均し直すのではなく、
 * 対象の PR 全体から区間ごとの代表値を出す。
 */
export function computeAuthorTotals(
  rows: CycleTimeRawRow[],
  mode: MetricMode,
): AuthorTotals {
  return {
    prCount: rows.length,
    stages: aggregateStages(partitionStageValues(rows), mode),
    total: aggregateValue(nonNullMergeTotals(rows), mode),
  }
}

export interface LongestPrRow {
  repositoryId: string
  repo: string
  number: number
  title: string
  url: string
  author: string
  authorDisplayName: string | null
  state: 'open' | 'closed' | 'merged'
  /** first commit → merge, computed as coding + pickup + review (null stages count as 0). */
  totalTime: number
  codingTime: number | null
  pickupTime: number | null
  reviewTime: number | null
  bottleneck: CycleStage | null
  mergedAt: string
}

/**
 * マージ済み PR を total (first commit → merge) の降順で返す。
 * `limit` を省くと全件。
 */
export function computeLongestPrs(
  rows: CycleTimeRawRow[],
  limit?: number,
): LongestPrRow[] {
  type Decorated = CycleTimeRawRow & { mergedAt: string; mergeTotal: number }
  const decorated: Decorated[] = []
  for (const r of rows) {
    if (r.mergedAt === null) continue
    const t = rowMergeTotal(r)
    if (t === null) continue
    decorated.push({ ...r, mergedAt: r.mergedAt, mergeTotal: t })
  }
  decorated.sort((a, b) => b.mergeTotal - a.mergeTotal)
  return decorated.slice(0, limit ?? decorated.length).map((r) => ({
    repositoryId: r.repositoryId,
    repo: r.repo,
    number: r.number,
    title: r.title,
    url: r.url,
    author: r.author,
    authorDisplayName: r.authorDisplayName,
    state: r.state,
    totalTime: r.mergeTotal,
    codingTime: r.codingTime,
    pickupTime: r.pickupTime,
    reviewTime: r.reviewTime,
    bottleneck: bottleneckStage(r),
    mergedAt: r.mergedAt,
  }))
}

export type PrSortKey = 'total' | 'coding' | 'pickup' | 'review' | 'mergedAt'
export type SortDirection = 'asc' | 'desc'

const PR_SORT_VALUE: Record<
  PrSortKey,
  (row: LongestPrRow) => number | string | null
> = {
  total: (r) => r.totalTime,
  coding: (r) => r.codingTime,
  pickup: (r) => r.pickupTime,
  review: (r) => r.reviewTime,
  mergedAt: (r) => r.mergedAt,
}

/**
 * PR 一覧の並べ替え。値のない区間 (null) は向きにかかわらず末尾に置く。
 * 同じ値のときは元の順 (total の降順) を保つ。
 */
export function sortPrRows(
  rows: readonly LongestPrRow[],
  key: PrSortKey,
  direction: SortDirection,
): LongestPrRow[] {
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
