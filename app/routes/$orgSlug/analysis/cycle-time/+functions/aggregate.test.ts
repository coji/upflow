import { describe, expect, test } from 'vitest'
import {
  computeAuthorRows,
  computeAuthorTotals,
  computeBottleneckMix,
  computeInsights,
  computeKpi,
  computePrRows,
  computeReleaseDays,
  sortPrRows,
  computeWeeklyTrend,
  filterRowsByWeek,
  type CycleTimeRawRow,
} from './aggregate'

const baseRow = (overrides: Partial<CycleTimeRawRow>): CycleTimeRawRow => ({
  repositoryId: 'repo-1',
  repo: 'service-a',
  number: 1,
  title: 'sample pr',
  url: 'https://example.invalid/pulls/1',
  author: 'alpha',
  authorDisplayName: 'Alpha User',
  state: 'merged',
  pullRequestCreatedAt: '2026-03-01T00:00:00.000Z',
  mergedAt: '2026-03-02T00:00:00.000Z',
  codingTime: 1,
  pickupTime: 1,
  reviewTime: 1,
  releasedAt: null,
  deployTime: null,
  totalTime: null,
  ...overrides,
})

describe('computeKpi', () => {
  test('median mode picks median per stage and counts PRs', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: 1,
        pickupTime: 0,
        reviewTime: 1,
      }),
      baseRow({
        number: 2,
        codingTime: 1,
        pickupTime: 2,
        reviewTime: 3,
      }),
      baseRow({
        number: 3,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 2,
      }),
    ]
    const prevRows = [
      baseRow({ number: 99, codingTime: 1, pickupTime: 1, reviewTime: 3 }),
    ]
    const kpi = computeKpi(rows, prevRows, 'median')
    expect(kpi.total).toBe(4)
    expect(kpi.focusStage).toBe('review')
    expect(kpi.focus).toBe(2)
    expect(kpi.prCount).toBe(3)
    expect(kpi.totalDelta.diff).toBe(-1)
  })

  test('average mode differs from median', () => {
    const rows = [
      baseRow({ number: 1, codingTime: 0, pickupTime: 0, reviewTime: 1 }),
      baseRow({ number: 2, codingTime: 0, pickupTime: 0, reviewTime: 1 }),
      baseRow({ number: 3, codingTime: 0, pickupTime: 0, reviewTime: 10 }),
    ]
    const med = computeKpi(rows, [], 'median')
    const avg = computeKpi(rows, [], 'average')
    expect(med.total).toBe(1)
    expect(avg.total).toBeCloseTo(4)
  })

  test('null stage values are excluded, not zeroed', () => {
    const rows = [
      baseRow({ number: 1, reviewTime: null }),
      baseRow({ number: 2, reviewTime: 3 }),
    ]
    expect(computeKpi(rows, [], 'median').focus).toBe(3)
  })

  test('empty current rows yields null metrics and zero count', () => {
    const kpi = computeKpi([], [], 'median')
    expect(kpi.total).toBeNull()
    expect(kpi.prCount).toBe(0)
    expect(kpi.totalDelta.diff).toBeNull()
  })

  test('an empty previous period gives no deltas (not +N PRs)', () => {
    const rows = [baseRow({ number: 1, reviewTime: 1 })]
    const kpi = computeKpi(rows, [], 'median')
    expect(kpi.prCountDelta.diff).toBeNull()
    expect(kpi.totalDelta.diff).toBeNull()
  })

  test('PR with all stages null is dropped from total but counted', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: null,
        pickupTime: null,
        reviewTime: null,
      }),
      baseRow({ number: 2, codingTime: 1, pickupTime: 1, reviewTime: 1 }),
    ]
    const kpi = computeKpi(rows, [], 'median')
    expect(kpi.total).toBe(3)
    expect(kpi.prCount).toBe(2)
  })
})

describe('computeWeeklyTrend', () => {
  test('buckets PRs by mergedAt week (Monday-start) in given timezone', () => {
    const since = '2026-03-02T00:00:00.000Z'
    const until = '2026-03-23T00:00:00.000Z'
    const rows = [
      baseRow({ number: 1, mergedAt: '2026-03-04T05:00:00.000Z' }),
      baseRow({ number: 2, mergedAt: '2026-03-08T22:00:00.000Z' }),
      baseRow({ number: 3, mergedAt: '2026-03-12T01:00:00.000Z' }),
    ]
    const trend = computeWeeklyTrend(rows, since, until, 'UTC', 'median')
    expect(trend).toHaveLength(3)
    expect(trend[0].prCount).toBe(2)
    expect(trend[1].prCount).toBe(1)
    expect(trend[2].prCount).toBe(0)
    expect(trend[2].coding).toBeNull()
  })

  test('marks the week the period ends inside as in progress', () => {
    const trend = (until: string) =>
      computeWeeklyTrend(
        [],
        '2026-03-02T00:00:00.000Z',
        until,
        'Asia/Tokyo',
        'median',
      ).map((w) => w.inProgress)
    // Wednesday 2026-03-11 12:00 JST: the second week is still running
    expect(trend('2026-03-11T03:00:00.000Z')).toEqual([false, true])
    // Monday 2026-03-16 00:00 JST: both weeks are complete
    expect(trend('2026-03-15T15:00:00.000Z')).toEqual([false, false])
  })

  test('week start follows Asia/Tokyo when timezone shifts the day', () => {
    const since = '2026-03-02T00:00:00.000Z'
    const until = '2026-03-09T00:00:00.000Z'
    const rows = [baseRow({ number: 1, mergedAt: '2026-03-01T23:00:00.000Z' })]
    const trend = computeWeeklyTrend(rows, since, until, 'Asia/Tokyo', 'median')
    expect(trend.length).toBeGreaterThan(0)
    expect(trend[0].prCount).toBe(1)
    expect(trend[0].coding).toBe(1)
  })

  test('returns [] when since is not before until', () => {
    expect(
      computeWeeklyTrend(
        [],
        '2026-03-10T00:00:00.000Z',
        '2026-03-01T00:00:00.000Z',
        'UTC',
        'median',
      ),
    ).toEqual([])
  })

  test('regression: release-branch merge bursts no longer concentrate on one week', () => {
    const rows = [
      baseRow({ number: 1, mergedAt: '2026-03-03T00:00:00.000Z' }),
      baseRow({ number: 2, mergedAt: '2026-03-05T00:00:00.000Z' }),
      baseRow({ number: 3, mergedAt: '2026-03-10T00:00:00.000Z' }),
      baseRow({ number: 4, mergedAt: '2026-03-12T00:00:00.000Z' }),
      baseRow({ number: 5, mergedAt: '2026-03-14T00:00:00.000Z' }),
    ]
    const trend = computeWeeklyTrend(
      rows,
      '2026-03-02T00:00:00.000Z',
      '2026-03-16T00:00:00.000Z',
      'UTC',
      'median',
    )
    expect(trend).toHaveLength(2)
    expect(trend[0].prCount).toBe(2)
    expect(trend[1].prCount).toBe(3)
  })
})

describe('filterRowsByWeek', () => {
  test('keeps only rows whose merge week (Monday-start) matches', () => {
    const rows = [
      baseRow({ number: 1, mergedAt: '2026-03-04T05:00:00.000Z' }),
      baseRow({ number: 2, mergedAt: '2026-03-08T22:00:00.000Z' }),
      baseRow({ number: 3, mergedAt: '2026-03-12T01:00:00.000Z' }),
      baseRow({ number: 4, mergedAt: null }),
    ]
    const out = filterRowsByWeek(rows, '2026-03-02', 'UTC')
    expect(out.map((r) => r.number)).toEqual([1, 2])
  })

  test('uses the given timezone to determine the week boundary', () => {
    const rows = [baseRow({ number: 1, mergedAt: '2026-03-01T23:00:00.000Z' })]
    expect(
      filterRowsByWeek(rows, '2026-03-02', 'Asia/Tokyo').map((r) => r.number),
    ).toEqual([1])
    expect(
      filterRowsByWeek(rows, '2026-03-02', 'UTC').map((r) => r.number),
    ).toEqual([])
  })
})

describe('computeBottleneckMix', () => {
  test('ratios sum to 1 when there is data', () => {
    const rows = [
      baseRow({ number: 1, codingTime: 2, pickupTime: 1, reviewTime: 4 }),
      baseRow({ number: 2, codingTime: 2, pickupTime: 1, reviewTime: 4 }),
    ]
    const mix = computeBottleneckMix(rows, 'median')
    const sum = mix.slices.reduce((s, x) => s + x.ratio, 0)
    expect(sum).toBeCloseTo(1)
    const review = mix.slices.find((s) => s.stage === 'review')
    expect(review?.value).toBe(4)
  })

  test('exactly three stages (no deploy)', () => {
    const mix = computeBottleneckMix(
      [baseRow({ codingTime: 1, pickupTime: 1, reviewTime: 1 })],
      'median',
    )
    expect(mix.slices.map((s) => s.stage)).toEqual([
      'coding',
      'pickup',
      'review',
    ])
  })

  test('handles empty rows with zero ratios', () => {
    const mix = computeBottleneckMix([], 'median')
    expect(mix.sum).toBe(0)
    for (const s of mix.slices) {
      expect(s.ratio).toBe(0)
      expect(s.value).toBe(0)
    }
  })
})

describe('computeAuthorTotals', () => {
  test('aggregates over all PRs, not over per-author values', () => {
    const rows = [
      baseRow({ author: 'alpha', number: 1, reviewTime: 1 }),
      baseRow({ author: 'alpha', number: 2, reviewTime: 1 }),
      baseRow({ author: 'alpha', number: 3, reviewTime: 1 }),
      baseRow({ author: 'beta', number: 4, reviewTime: 9 }),
    ]
    const totals = computeAuthorTotals(rows, 'average')
    expect(totals.prCount).toBe(4)
    expect(totals.stages.review).toBe(3)
    expect(totals.total).toBe(5)
  })

  test('stage with no values is null', () => {
    const totals = computeAuthorTotals(
      [baseRow({ reviewTime: null })],
      'median',
    )
    expect(totals.stages.review).toBeNull()
    expect(totals.stages.coding).toBe(1)
  })

  test('empty rows', () => {
    const totals = computeAuthorTotals([], 'median')
    expect(totals).toEqual({
      prCount: 0,
      stages: { coding: null, pickup: null, review: null, deploy: null },
      total: null,
    })
  })
})

describe('computeAuthorRows', () => {
  test('groups by author and computes Review p75 and change vs prev', () => {
    const rows = [
      baseRow({
        author: 'alpha',
        authorDisplayName: 'Alpha',
        number: 1,
        codingTime: 1,
        pickupTime: 0,
        reviewTime: 1,
      }),
      baseRow({
        author: 'alpha',
        authorDisplayName: 'Alpha',
        number: 2,
        codingTime: 1,
        pickupTime: 2,
        reviewTime: 3,
      }),
      baseRow({
        author: 'alpha',
        authorDisplayName: 'Alpha',
        number: 3,
        codingTime: 1,
        pickupTime: 3,
        reviewTime: 5,
      }),
      baseRow({
        author: 'beta',
        authorDisplayName: 'Beta',
        number: 4,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 2,
      }),
    ]
    const prev = [
      baseRow({
        author: 'alpha',
        authorDisplayName: 'Alpha',
        number: 11,
        codingTime: 2,
        pickupTime: 4,
        reviewTime: 4,
      }),
    ]
    const out = computeAuthorRows(rows, prev, 'median')
    expect(out.map((a) => a.author)).toEqual(['alpha', 'beta'])

    const alpha = out.find((a) => a.author === 'alpha')
    expect(alpha?.prCount).toBe(3)
    expect(alpha?.total).toBe(6)
    expect(alpha?.reviewP75).toBeCloseTo(4)
    expect(alpha?.changeVsPrev.diff).toBe(-4)
    expect(alpha?.composition.reduce((s, c) => s + c.ratio, 0)).toBeCloseTo(1)
    expect(alpha?.stages).toEqual({
      coding: 1,
      pickup: 2,
      review: 3,
      deploy: null,
    })

    const beta = out.find((a) => a.author === 'beta')
    expect(beta?.prCount).toBe(1)
    expect(beta?.changeVsPrev.diff).toBeNull()
  })

  test('main driver is the largest non-zero stage', () => {
    const rows = [
      baseRow({
        author: 'gamma',
        authorDisplayName: 'Gamma',
        number: 1,
        codingTime: 1,
        pickupTime: 0.5,
        reviewTime: 5,
      }),
    ]
    const out = computeAuthorRows(rows, [], 'median')
    expect(out[0].mainDriver).toBe('review')
  })

  test('falls back to login when display name is empty', () => {
    const rows = [
      baseRow({ author: 'delta', authorDisplayName: '   ', number: 1 }),
    ]
    const out = computeAuthorRows(rows, [], 'median')
    expect(out[0].displayName).toBe('delta')
  })

  test('groups authors case-insensitively (login casing varies across PRs)', () => {
    const rows = [
      baseRow({
        author: 'Alpha',
        authorDisplayName: 'Alpha',
        number: 1,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 1,
      }),
      baseRow({
        author: 'alpha',
        authorDisplayName: 'Alpha',
        number: 2,
        codingTime: 1,
        pickupTime: 2,
        reviewTime: 1,
      }),
      baseRow({
        author: 'ALPHA',
        authorDisplayName: 'Alpha',
        number: 3,
        codingTime: 1,
        pickupTime: 3,
        reviewTime: 1,
      }),
    ]
    const prev = [
      baseRow({
        author: 'Alpha',
        number: 11,
        codingTime: 2,
        pickupTime: 4,
        reviewTime: 2,
      }),
      baseRow({
        author: 'alpha',
        number: 12,
        codingTime: 2,
        pickupTime: 5,
        reviewTime: 2,
      }),
    ]
    const out = computeAuthorRows(rows, prev, 'median')
    expect(out).toHaveLength(1)
    expect(out[0].prCount).toBe(3)
    expect(out[0].author.toLowerCase()).toBe('alpha')
    expect(out[0].author).toBe('Alpha')
    expect(out[0].changeVsPrev.diff).not.toBeNull()
  })
})

describe('sortPrRows', () => {
  const prs = computePrRows([
    baseRow({
      number: 1,
      codingTime: 1,
      pickupTime: null,
      reviewTime: 3,
      mergedAt: '2026-03-03T00:00:00.000Z',
    }),
    baseRow({
      number: 2,
      codingTime: 4,
      pickupTime: 2,
      reviewTime: 1,
      mergedAt: '2026-03-01T00:00:00.000Z',
    }),
    baseRow({
      number: 3,
      codingTime: 2,
      pickupTime: 1,
      reviewTime: 3,
      mergedAt: '2026-03-02T00:00:00.000Z',
    }),
  ])

  test('sorts by a stage both ways', () => {
    expect(sortPrRows(prs, 'coding', 'desc').map((r) => r.number)).toEqual([
      2, 3, 1,
    ])
    expect(sortPrRows(prs, 'coding', 'asc').map((r) => r.number)).toEqual([
      1, 3, 2,
    ])
  })

  test('keeps null stages last in either direction', () => {
    expect(sortPrRows(prs, 'pickup', 'desc').map((r) => r.number)).toEqual([
      2, 3, 1,
    ])
    expect(sortPrRows(prs, 'pickup', 'asc').map((r) => r.number)).toEqual([
      3, 2, 1,
    ])
  })

  test('ties keep the input order', () => {
    expect(sortPrRows(prs, 'review', 'desc').map((r) => r.number)).toEqual([
      3, 1, 2,
    ])
  })

  test('sorts by merge date', () => {
    expect(sortPrRows(prs, 'date', 'desc').map((r) => r.number)).toEqual([
      1, 3, 2,
    ])
  })
})

describe('computePrRows', () => {
  test('returns every merged PR without a limit', () => {
    const rows = [
      baseRow({ number: 1 }),
      baseRow({ number: 2, mergedAt: null }),
      baseRow({ number: 3 }),
    ]
    expect(computePrRows(rows).map((r) => r.number)).toEqual([1, 3])
  })

  test('sorts by merge total desc', () => {
    const rows = [
      baseRow({ number: 1, codingTime: 1, pickupTime: 1, reviewTime: 3 }),
      baseRow({ number: 2, codingTime: 4, pickupTime: 4, reviewTime: 4 }),
      baseRow({ number: 3, codingTime: 2, pickupTime: 3, reviewTime: 3 }),
    ]
    const out = computePrRows(rows)
    expect(out.map((r) => r.number)).toEqual([2, 3, 1])
    expect(out[0].totalTime).toBe(12)
    expect(out[1].totalTime).toBe(8)
  })

  test('bottleneck is the largest stage', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: 1,
        pickupTime: 0.5,
        reviewTime: 7,
      }),
    ]
    expect(computePrRows(rows)[0].bottleneck).toBe('review')
  })

  test('PR with all-null stages is dropped (no merge total)', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: null,
        pickupTime: null,
        reviewTime: null,
      }),
      baseRow({ number: 2, codingTime: 1, pickupTime: 1, reviewTime: 1 }),
    ]
    const out = computePrRows(rows)
    expect(out.map((r) => r.number)).toEqual([2])
  })

  test('skips rows without mergedAt', () => {
    const rows = [
      baseRow({ number: 1, mergedAt: null }),
      baseRow({ number: 2, codingTime: 1, pickupTime: 1, reviewTime: 1 }),
    ]
    const out = computePrRows(rows)
    expect(out.map((r) => r.number)).toEqual([2])
  })

  test('eventAt is mergedAt in merge basis', () => {
    const rows = [
      baseRow({
        number: 1,
        mergedAt: '2026-03-15T12:00:00.000Z',
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 1,
      }),
    ]
    expect(computePrRows(rows)[0].eventAt).toBe('2026-03-15T12:00:00.000Z')
  })
})

describe('computeInsights', () => {
  const mode = 'median' as const

  test('caps to 3 entries', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 5,
      }),
      baseRow({
        number: 2,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 5,
      }),
    ]
    const prev = [
      baseRow({
        number: 11,
        codingTime: 1,
        pickupTime: 5,
        reviewTime: 1,
      }),
    ]
    const mix = computeBottleneckMix(rows, mode)
    const prevMix = computeBottleneckMix(prev, mode)
    const out = computeInsights({
      current: rows,
      previous: prev,
      mix,
      prevMix,
      mode,
      unit: 'd',
    })
    expect(out.length).toBeLessThanOrEqual(3)
  })

  test('returns review-dominance string when review is the largest stage', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 6,
      }),
    ]
    const prev = [
      baseRow({
        number: 11,
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 3,
      }),
    ]
    const mix = computeBottleneckMix(rows, mode)
    const prevMix = computeBottleneckMix(prev, mode)
    const out = computeInsights({
      current: rows,
      previous: prev,
      mix,
      prevMix,
      mode,
      unit: 'd',
    })
    expect(out[0]).toMatch(/^Review time is the main driver/)
  })

  test('writes the change in the unit the rest of the screen uses', () => {
    const rows = [baseRow({ codingTime: 0.1, pickupTime: 0.1, reviewTime: 1 })]
    const prev = [
      baseRow({
        number: 11,
        codingTime: 0.1,
        pickupTime: 0.1,
        reviewTime: 0.5,
      }),
    ]
    const insights = (unit: 'd' | 'h') =>
      computeInsights({
        current: rows,
        previous: prev,
        mix: computeBottleneckMix(rows, mode),
        prevMix: computeBottleneckMix(prev, mode),
        mode,
        unit,
      })
    expect(insights('d')[0]).toContain('increased 0.5d')
    expect(insights('h')[0]).toContain('increased 12.0h')
  })

  test('main driver follows the actual largest stage (not hardcoded review)', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: 0.05,
        pickupTime: 0.2,
        reviewTime: 0.12,
      }),
    ]
    const prev = [
      baseRow({
        number: 11,
        codingTime: 0.05,
        pickupTime: 0.25,
        reviewTime: 0.12,
      }),
    ]
    const mix = computeBottleneckMix(rows, mode)
    const prevMix = computeBottleneckMix(prev, mode)
    const out = computeInsights({
      current: rows,
      previous: prev,
      mix,
      prevMix,
      mode,
      unit: 'd',
    })
    expect(out[0]).toMatch(/^Pickup time is the main driver/)
    expect(out.some((s) => /Review time is the main driver/.test(s))).toBe(
      false,
    )
  })

  test('improvement insight only fires for non-dominant stages', () => {
    const rows = [
      baseRow({
        number: 1,
        codingTime: 0.1,
        pickupTime: 0.5,
        reviewTime: 0.1,
      }),
    ]
    const prev = [
      baseRow({
        number: 11,
        codingTime: 0.1,
        pickupTime: 1.0,
        reviewTime: 0.1,
      }),
    ]
    const mix = computeBottleneckMix(rows, mode)
    const prevMix = computeBottleneckMix(prev, mode)
    const out = computeInsights({
      current: rows,
      previous: prev,
      mix,
      prevMix,
      mode,
      unit: 'd',
    })
    expect(out.filter((s) => /^Pickup time/.test(s))).toHaveLength(1)
  })

  test('empty current period returns []', () => {
    const out = computeInsights({
      current: [],
      previous: [],
      mix: computeBottleneckMix([], mode),
      prevMix: computeBottleneckMix([], mode),
      mode,
      unit: 'd',
    })
    expect(out).toEqual([])
  })
})

describe('release basis', () => {
  const released = (overrides: Partial<CycleTimeRawRow>) =>
    baseRow({
      releasedAt: '2026-03-10T03:00:00.000Z',
      deployTime: 4,
      totalTime: 7,
      ...overrides,
    })

  test('KPI uses stored totalTime and focuses on deploy', () => {
    const rows = [
      released({ number: 1, totalTime: 7, deployTime: 4 }),
      released({ number: 2, totalTime: 9, deployTime: 6 }),
      released({ number: 3, totalTime: 20, deployTime: 16 }),
    ]
    const kpi = computeKpi(rows, null, 'median', 'release')
    expect(kpi.total).toBe(9)
    expect(kpi.focusStage).toBe('deploy')
    expect(kpi.focus).toBe(6)
    expect(kpi.totalDelta.diff).toBeNull()
  })

  test('buckets weeks by release date, not merge date', () => {
    const rows = [
      released({
        number: 1,
        mergedAt: '2026-03-01T00:00:00.000Z',
        releasedAt: '2026-03-10T03:00:00.000Z',
      }),
    ]
    const weeks = computeWeeklyTrend(
      rows,
      '2026-02-23T00:00:00.000Z',
      '2026-03-16T00:00:00.000Z',
      'UTC',
      'median',
      'release',
    )
    expect(weeks.find((w) => w.prCount > 0)?.weekStart).toBe('2026-03-09')
    expect(weeks.find((w) => w.prCount > 0)?.deploy).toBe(4)
    expect(filterRowsByWeek(rows, '2026-03-09', 'UTC', 'release')).toHaveLength(
      1,
    )
  })

  test('mix and PR rows include deploy', () => {
    const rows = [
      released({
        codingTime: 1,
        pickupTime: 1,
        reviewTime: 1,
        deployTime: 9,
        totalTime: 12,
      }),
    ]
    expect(
      computeBottleneckMix(rows, 'median', 'release').slices.map(
        (s) => s.stage,
      ),
    ).toEqual(['coding', 'pickup', 'review', 'deploy'])
    const [pr] = computePrRows(rows, 'release')
    expect(pr.totalTime).toBe(12)
    expect(pr.deployTime).toBe(9)
    expect(pr.bottleneck).toBe('deploy')
    expect(pr.eventAt).toBe('2026-03-10T03:00:00.000Z')
  })

  test('merge basis ignores deploy even when present', () => {
    const rows = [released({ deployTime: 30 })]
    expect(computePrRows(rows)[0].deployTime).toBeNull()
    expect(computePrRows(rows)[0].totalTime).toBe(3)
  })

  test('unreleased rows are skipped from PR rows', () => {
    expect(computePrRows([baseRow({})], 'release')).toEqual([])
  })

  test('author rows without previous rows have no change', () => {
    const [row] = computeAuthorRows([released({})], null, 'median', 'release')
    expect(row.changeVsPrev).toEqual({ diff: null, pct: null })
    expect(row.stages.deploy).toBe(4)
  })

  test('release days group by date in the org timezone, newest first', () => {
    const rows = [
      released({ number: 1, releasedAt: '2026-03-10T16:00:00.000Z' }),
      released({ number: 2, releasedAt: '2026-03-10T03:00:00.000Z' }),
      released({ number: 3, releasedAt: '2026-03-12T03:00:00.000Z' }),
    ]
    const days = computeReleaseDays(rows, 'Asia/Tokyo', 'median')
    expect(days.map((d) => [d.date, d.prCount])).toEqual([
      ['2026-03-12', 1],
      ['2026-03-11', 1],
      ['2026-03-10', 1],
    ])
  })
})

describe('insights without a comparable previous period', () => {
  test('only states the largest stage', () => {
    const rows = [baseRow({ codingTime: 1, pickupTime: 1, reviewTime: 6 })]
    const mix = computeBottleneckMix(rows, 'median')
    expect(
      computeInsights({
        current: rows,
        previous: null,
        mix,
        prevMix: null,
        mode: 'median',
        unit: 'd',
      }),
    ).toEqual(['Review accounts for 75% of cycle time in this selection.'])
  })
})
