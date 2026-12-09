import {
  eventDateOf,
  eventWeekOf,
  type Basis,
  type CycleTimeRawRow,
} from './aggregate'

/**
 * 画面上のクリックで付け外しする絞り込み。URL の search params に持ち、
 * 画面のすべてのパネルに効かせる。リポジトリはサーバー側で絞るので含めない。
 */
export interface CrossFilter {
  /** 基準日が属する週の月曜日 (YYYY-MM-DD) */
  week: string | null
  /** 作成者の login */
  author: string | null
  /** リリース日 (YYYY-MM-DD)。release 基準のときだけ効く */
  release: string | null
}

export type CrossFilterKey = keyof CrossFilter

export const CROSS_FILTER_KEYS: readonly CrossFilterKey[] = [
  'week',
  'author',
  'release',
] as const

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const EMPTY_CROSS_FILTER: CrossFilter = {
  week: null,
  author: null,
  release: null,
}

export function parseBasis(value: string | null): Basis {
  return value === 'release' ? 'release' : 'merge'
}

export function parseCrossFilter(
  params: URLSearchParams,
  basis: Basis,
): CrossFilter {
  const date = (key: string) => {
    const v = params.get(key)
    return v !== null && DATE_PATTERN.test(v) ? v : null
  }
  const author = params.get('author')?.trim()
  return {
    week: date('week'),
    author: author ? author : null,
    release: basis === 'release' ? date('release') : null,
  }
}

/**
 * 絞り込みを行に適用する。`except` に指定した軸は適用しない。
 * クリックした軸のパネル自体は絞らずに選択を強調するために使う
 * (週のグラフは週で絞らない、作成者の表は作成者で絞らない)。
 */
export function applyCrossFilter(
  rows: CycleTimeRawRow[],
  filter: CrossFilter,
  timezone: string,
  basis: Basis,
  except?: CrossFilterKey,
): CycleTimeRawRow[] {
  const week = except === 'week' ? null : filter.week
  const author =
    except === 'author' || filter.author === null
      ? null
      : filter.author.toLowerCase()
  const release =
    except === 'release' || basis !== 'release' ? null : filter.release
  if (week === null && author === null && release === null) return rows
  return rows.filter(
    (row) =>
      (author === null || row.author.toLowerCase() === author) &&
      (week === null || eventWeekOf(row, timezone, basis) === week) &&
      (release === null || eventDateOf(row, timezone, 'release') === release),
  )
}

/**
 * 前期間と比べられるか。週やリリース日は期間の一部を切り出すので、
 * 前期間全体と比べると意味が変わる。作成者だけなら同じ作成者の前期間と比べる。
 */
export function isComparableToPrevious(filter: CrossFilter): boolean {
  return filter.week === null && filter.release === null
}

/**
 * True when going from `currentUrl` to `nextUrl` changes only the cross-filter
 * params, which the page applies to the rows it already has. A revalidation
 * that is not a navigation (the team switcher's `revalidate()` after it
 * rewrites the team cookie) arrives with the same URL on both sides; that is
 * not a cross-filter change, because the cookie may have changed what the
 * loader returns.
 */
export function isCrossFilterOnlyChange(
  currentUrl: URL,
  nextUrl: URL,
): boolean {
  if (currentUrl.href === nextUrl.href) return false
  if (currentUrl.pathname !== nextUrl.pathname) return false
  const withoutCrossFilter = (url: URL) => {
    const params = new URLSearchParams(url.search)
    for (const key of CROSS_FILTER_KEYS) params.delete(key)
    params.sort()
    return params.toString()
  }
  return withoutCrossFilter(currentUrl) === withoutCrossFilter(nextUrl)
}
