import { describe, expect, test } from 'vitest'
import type { CycleTimeRawRow } from './aggregate'
import {
  applyCrossFilter,
  EMPTY_CROSS_FILTER,
  isComparableToPrevious,
  isCrossFilterOnlyChange,
  parseBasis,
  parseCrossFilter,
} from './cross-filter'

const row = (overrides: Partial<CycleTimeRawRow>): CycleTimeRawRow => ({
  repositoryId: 'repo-1',
  repo: 'service-a',
  number: 1,
  title: 'sample pr',
  url: 'https://example.invalid/pulls/1',
  author: 'alpha',
  authorDisplayName: null,
  state: 'merged',
  pullRequestCreatedAt: '2026-03-01T00:00:00.000Z',
  mergedAt: '2026-03-03T00:00:00.000Z',
  releasedAt: '2026-03-10T03:00:00.000Z',
  codingTime: 1,
  pickupTime: 1,
  reviewTime: 1,
  deployTime: 7,
  totalTime: 10,
  ...overrides,
})

describe('parseCrossFilter', () => {
  test('reads week, author and release', () => {
    const params = new URLSearchParams(
      'week=2026-03-02&author=Alpha&release=2026-03-10',
    )
    expect(parseCrossFilter(params, 'release')).toEqual({
      week: '2026-03-02',
      author: 'Alpha',
      release: '2026-03-10',
    })
  })

  test('drops malformed dates and blank authors', () => {
    const params = new URLSearchParams('week=03-02&author=%20&release=x')
    expect(parseCrossFilter(params, 'release')).toEqual(EMPTY_CROSS_FILTER)
  })

  test('release date only applies to the release basis', () => {
    const params = new URLSearchParams('release=2026-03-10')
    expect(parseCrossFilter(params, 'merge').release).toBeNull()
  })

  test('parseBasis defaults to merge', () => {
    expect(parseBasis(null)).toBe('merge')
    expect(parseBasis('bogus')).toBe('merge')
    expect(parseBasis('release')).toBe('release')
  })
})

describe('applyCrossFilter', () => {
  const rows = [
    row({ number: 1, author: 'alpha' }),
    row({ number: 2, author: 'Beta' }),
    row({
      number: 3,
      author: 'alpha',
      mergedAt: '2026-03-10T00:00:00.000Z',
      releasedAt: '2026-03-17T03:00:00.000Z',
    }),
  ]
  const numbers = (list: CycleTimeRawRow[]) => list.map((r) => r.number)

  test('no filter returns the rows as-is', () => {
    expect(applyCrossFilter(rows, EMPTY_CROSS_FILTER, 'UTC', 'merge')).toBe(
      rows,
    )
  })

  test('author matches case-insensitively', () => {
    const filter = { ...EMPTY_CROSS_FILTER, author: 'beta' }
    expect(numbers(applyCrossFilter(rows, filter, 'UTC', 'merge'))).toEqual([2])
  })

  test('week follows the basis date', () => {
    const filter = { ...EMPTY_CROSS_FILTER, week: '2026-03-09' }
    expect(numbers(applyCrossFilter(rows, filter, 'UTC', 'merge'))).toEqual([3])
    expect(numbers(applyCrossFilter(rows, filter, 'UTC', 'release'))).toEqual([
      1, 2,
    ])
  })

  test('filters combine, and except leaves one axis out', () => {
    const filter = {
      ...EMPTY_CROSS_FILTER,
      author: 'alpha',
      week: '2026-03-02',
    }
    expect(numbers(applyCrossFilter(rows, filter, 'UTC', 'merge'))).toEqual([1])
    expect(
      numbers(applyCrossFilter(rows, filter, 'UTC', 'merge', 'week')),
    ).toEqual([1, 3])
    expect(
      numbers(applyCrossFilter(rows, filter, 'UTC', 'merge', 'author')),
    ).toEqual([1, 2])
  })

  test('release date uses the org timezone and is ignored in merge basis', () => {
    const filter = { ...EMPTY_CROSS_FILTER, release: '2026-03-10' }
    expect(
      numbers(applyCrossFilter(rows, filter, 'Asia/Tokyo', 'release')),
    ).toEqual([1, 2])
    expect(numbers(applyCrossFilter(rows, filter, 'UTC', 'merge'))).toEqual([
      1, 2, 3,
    ])
  })
})

describe('comparison and presence', () => {
  test('only author-only filters stay comparable to the previous period', () => {
    expect(isComparableToPrevious(EMPTY_CROSS_FILTER)).toBe(true)
    expect(
      isComparableToPrevious({ ...EMPTY_CROSS_FILTER, author: 'alpha' }),
    ).toBe(true)
    expect(
      isComparableToPrevious({ ...EMPTY_CROSS_FILTER, week: '2026-03-02' }),
    ).toBe(false)
    expect(
      isComparableToPrevious({ ...EMPTY_CROSS_FILTER, release: '2026-03-10' }),
    ).toBe(false)
  })
})

describe('isCrossFilterOnlyChange', () => {
  const base = 'https://example.invalid/org/analysis/cycle-time'
  const url = (search: string) => new URL(`${base}${search}`)

  test('a revalidation with the same URL is not a cross-filter change', () => {
    // the team switcher rewrites the cookie and calls revalidate() without
    // changing the URL; the loader must run again
    expect(isCrossFilterOnlyChange(url('?period=3'), url('?period=3'))).toBe(
      false,
    )
    expect(isCrossFilterOnlyChange(url(''), url(''))).toBe(false)
  })

  test('only cross-filter params changed', () => {
    expect(
      isCrossFilterOnlyChange(url('?period=3'), url('?period=3&author=alpha')),
    ).toBe(true)
    expect(
      isCrossFilterOnlyChange(url('?author=alpha&period=3'), url('?period=3')),
    ).toBe(true)
  })

  test('a server-side param changed', () => {
    expect(isCrossFilterOnlyChange(url('?period=3'), url('?period=6'))).toBe(
      false,
    )
    expect(isCrossFilterOnlyChange(url(''), url('?team=team-1'))).toBe(false)
  })

  test('another page', () => {
    expect(
      isCrossFilterOnlyChange(
        url('?period=3'),
        new URL('https://example.invalid/org/analysis/reviews?period=3'),
      ),
    ).toBe(false)
  })
})
