import { diffInDays } from '~/app/libs/business-hours'
import { m } from '~/app/paraglide/messages'

/**
 * PR の経過時間の数え方。組織で 1 つに決め、Review Stacks・人ごとの画面・
 * ポップオーバー・Throughput・Inventory が同じ数え方で日数を出す。
 * - business: 営業日 (土日と日本の祝日を除く)
 * - calendar: 暦日
 */
export const DURATION_BASES = ['business', 'calendar'] as const
export type DurationBasis = (typeof DURATION_BASES)[number]

export const DEFAULT_DURATION_BASIS: DurationBasis = 'business'

export const toDurationBasis = (value: unknown): DurationBasis =>
  value === 'calendar' ? 'calendar' : DEFAULT_DURATION_BASIS

/** `start` から `end` までの日数 (小数)。数え方は組織の設定に従う */
export const elapsedDays = (
  start: string,
  end: string,
  basis: DurationBasis,
  timezone: string,
): number => diffInDays(start, end, basis === 'business', timezone)

/** 「営業日 / 暦日」。列の見出しや凡例に添える単位 */
export const durationBasisLabel = (basis: DurationBasis): string =>
  basis === 'business'
    ? m.duration_basis_business()
    : m.duration_basis_calendar()
