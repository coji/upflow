import dayjs from '~/app/libs/dayjs'
import { average, median } from '~/app/libs/stats'

export type MetricMode = 'median' | 'average'

export type ReleaseStage = 'coding' | 'pickup' | 'review' | 'deploy'

export const RELEASE_STAGES: readonly ReleaseStage[] = [
  'coding',
  'pickup',
  'review',
  'deploy',
] as const

export interface ReleasedPrRow {
  repositoryId: string
  repo: string
  number: number
  title: string
  url: string
  author: string
  authorDisplayName: string | null
  mergedAt: string | null
  releasedAt: string
  codingTime: number | null
  pickupTime: number | null
  reviewTime: number | null
  deployTime: number | null
  totalTime: number | null
}

const STAGE_KEY: Record<
  ReleaseStage,
  'codingTime' | 'pickupTime' | 'reviewTime' | 'deployTime'
> = {
  coding: 'codingTime',
  pickup: 'pickupTime',
  review: 'reviewTime',
  deploy: 'deployTime',
}

export interface StageSummary {
  prCount: number
  stages: Record<ReleaseStage, number | null>
  total: number | null
}

function aggregate(values: number[], mode: MetricMode): number | null {
  return mode === 'median' ? median(values) : average(values)
}

function nonNull(values: (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null)
}

/** PR の集合から段階ごとと total の代表値を出す。値のない段階は null */
export function summarizeStages(
  rows: readonly ReleasedPrRow[],
  mode: MetricMode,
): StageSummary {
  const stages = Object.fromEntries(
    RELEASE_STAGES.map((stage) => [
      stage,
      aggregate(nonNull(rows.map((r) => r[STAGE_KEY[stage]])), mode),
    ]),
  ) as Record<ReleaseStage, number | null>
  return {
    prCount: rows.length,
    stages,
    total: aggregate(nonNull(rows.map((r) => r.totalTime)), mode),
  }
}

/** 組織のタイムゾーンでのリリース日 (YYYY-MM-DD) */
export function releaseDateOf(row: ReleasedPrRow, timezone: string): string {
  return dayjs.utc(row.releasedAt).tz(timezone).format('YYYY-MM-DD')
}

export interface ReleaseDayRow extends StageSummary {
  /** YYYY-MM-DD (組織のタイムゾーン) */
  date: string
}

/** リリース日ごとに集計する。新しい日付が先 */
export function groupByReleaseDate(
  rows: readonly ReleasedPrRow[],
  timezone: string,
  mode: MetricMode,
): ReleaseDayRow[] {
  const byDate = new Map<string, ReleasedPrRow[]>()
  for (const row of rows) {
    const date = releaseDateOf(row, timezone)
    const list = byDate.get(date)
    if (list) list.push(row)
    else byDate.set(date, [row])
  }
  return [...byDate.entries()]
    .map(([date, list]) => ({ date, ...summarizeStages(list, mode) }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/** 指定したリリース日の PR を total の降順で返す (total が null のものは末尾) */
export function releasedPrsOn(
  rows: readonly ReleasedPrRow[],
  date: string,
  timezone: string,
): ReleasedPrRow[] {
  return rows
    .filter((r) => releaseDateOf(r, timezone) === date)
    .sort((a, b) => (b.totalTime ?? -1) - (a.totalTime ?? -1))
}
