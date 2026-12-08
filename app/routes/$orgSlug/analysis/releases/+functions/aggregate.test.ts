import { describe, expect, test } from 'vitest'
import {
  groupByReleaseDate,
  releasedPrsOn,
  summarizeStages,
  type ReleasedPrRow,
} from './aggregate'

const TZ = 'Asia/Tokyo'

const row = (overrides: Partial<ReleasedPrRow>): ReleasedPrRow => ({
  repositoryId: 'repo-1',
  repo: 'service-a',
  number: 1,
  title: 'sample pr',
  url: 'https://example.invalid/pulls/1',
  author: 'alpha',
  authorDisplayName: 'Alpha',
  mergedAt: '2026-03-01T00:00:00.000Z',
  releasedAt: '2026-03-02T01:00:00.000Z',
  codingTime: 1,
  pickupTime: 1,
  reviewTime: 1,
  deployTime: 1,
  totalTime: 4,
  ...overrides,
})

describe('summarizeStages', () => {
  test('average and median per stage, skipping nulls', () => {
    const rows = [
      row({ number: 1, reviewTime: null, deployTime: 1, totalTime: 3 }),
      row({ number: 2, reviewTime: 2, deployTime: 2, totalTime: 6 }),
      row({ number: 3, reviewTime: 4, deployTime: 6, totalTime: 12 }),
    ]
    expect(summarizeStages(rows, 'average')).toEqual({
      prCount: 3,
      stages: { coding: 1, pickup: 1, review: 3, deploy: 3 },
      total: 7,
    })
    expect(summarizeStages(rows, 'median').stages.deploy).toBe(2)
  })

  test('empty', () => {
    expect(summarizeStages([], 'median')).toEqual({
      prCount: 0,
      stages: { coding: null, pickup: null, review: null, deploy: null },
      total: null,
    })
  })
})

describe('groupByReleaseDate', () => {
  test('groups by the release date in the org timezone, newest first', () => {
    const rows = [
      // 2026-03-02 23:30 JST
      row({ number: 1, releasedAt: '2026-03-02T14:30:00.000Z', totalTime: 2 }),
      // 2026-03-03 00:30 JST (UTC では 3/2)
      row({ number: 2, releasedAt: '2026-03-02T15:30:00.000Z', totalTime: 4 }),
      row({ number: 3, releasedAt: '2026-03-03T01:00:00.000Z', totalTime: 8 }),
    ]
    const out = groupByReleaseDate(rows, TZ, 'average')
    expect(out.map((d) => [d.date, d.prCount, d.total])).toEqual([
      ['2026-03-03', 2, 6],
      ['2026-03-02', 1, 2],
    ])
  })
})

describe('releasedPrsOn', () => {
  test('PRs of one release date, longest first, null total last', () => {
    const rows = [
      row({ number: 1, totalTime: null }),
      row({ number: 2, totalTime: 3 }),
      row({ number: 3, totalTime: 9 }),
      row({ number: 4, releasedAt: '2026-03-05T01:00:00.000Z' }),
    ]
    expect(releasedPrsOn(rows, '2026-03-02', TZ).map((r) => r.number)).toEqual([
      3, 2, 1,
    ])
  })
})
