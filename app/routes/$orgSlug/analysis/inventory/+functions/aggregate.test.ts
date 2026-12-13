import { describe, expect, test } from 'vitest'

import dayjs from '~/app/libs/dayjs'

import {
  aggregateWeeklyOpenPRInventory,
  isOpenAtSnapshot,
  type OpenPRInventoryRawRow,
} from './aggregate'

const baseRow = (
  overrides: Partial<OpenPRInventoryRawRow>,
): OpenPRInventoryRawRow => ({
  repositoryId: 'repo-1',
  number: 1,
  pullRequestCreatedAt: '2024-06-01T00:00:00.000Z',
  mergedAt: null,
  closedAt: null,
  firstReviewedAt: null,
  ...overrides,
})

describe('isOpenAtSnapshot', () => {
  test('mergedAt/closedAt exactly at snapshotAt are not open', () => {
    const snap = '2024-06-09T12:00:00.000Z'
    expect(
      isOpenAtSnapshot(
        baseRow({
          pullRequestCreatedAt: '2024-06-01T00:00:00.000Z',
          mergedAt: snap,
          closedAt: null,
        }),
        snap,
      ),
    ).toBe(false)
    expect(
      isOpenAtSnapshot(
        baseRow({
          pullRequestCreatedAt: '2024-06-01T00:00:00.000Z',
          mergedAt: null,
          closedAt: snap,
        }),
        snap,
      ),
    ).toBe(false)
  })
})

describe('aggregateWeeklyOpenPRInventory', () => {
  const tz = 'UTC'

  const allBucketKeys = [
    'daysUnder1',
    'days1to3',
    'days3to7',
    'days7to14',
    'days14to30',
    'days31Plus',
  ] as const

  test('counts only PRs open at each week snapshot', () => {
    const snapshotSunday = '2024-06-09T23:59:59.999Z'
    const sinceDate = '2024-06-01T00:00:00.000Z'
    const now = snapshotSunday

    const rows: OpenPRInventoryRawRow[] = [
      baseRow({
        number: 1,
        pullRequestCreatedAt: '2024-06-08T12:00:00.000Z',
        mergedAt: null,
        closedAt: null,
      }),
      baseRow({
        number: 2,
        pullRequestCreatedAt: '2024-06-01T00:00:00.000Z',
        mergedAt: '2024-06-05T00:00:00.000Z',
        closedAt: null,
      }),
    ]

    const { weeks } = aggregateWeeklyOpenPRInventory(rows, sinceDate, now, tz)
    const w = weeks.find((x) => x.snapshotAt === snapshotSunday)
    expect(w?.total).toBe(1)
    expect(w?.days1to3).toBe(1)
  })

  test('bucket boundaries (age days)', () => {
    const snapshotSunday = '2024-06-09T23:59:59.999Z'
    const sinceDate = '2024-05-01T00:00:00.000Z'
    const now = snapshotSunday

    const cases: {
      age: number
      key: (typeof allBucketKeys)[number]
    }[] = [
      { age: 0, key: 'daysUnder1' },
      { age: 1, key: 'days1to3' },
      { age: 2, key: 'days1to3' },
      { age: 3, key: 'days3to7' },
      { age: 6, key: 'days3to7' },
      { age: 7, key: 'days7to14' },
      { age: 13, key: 'days7to14' },
      { age: 14, key: 'days14to30' },
      { age: 29, key: 'days14to30' },
      { age: 30, key: 'days31Plus' },
      { age: 31, key: 'days31Plus' },
    ]

    for (const { age, key } of cases) {
      const created = dayjs
        .utc(snapshotSunday)
        .tz(tz)
        .subtract(age, 'day')
        .toISOString()
      const { weeks } = aggregateWeeklyOpenPRInventory(
        [baseRow({ number: age, pullRequestCreatedAt: created })],
        sinceDate,
        now,
        tz,
      )
      const w = weeks.find((x) => x.snapshotAt === snapshotSunday)
      expect(w, `age ${age}`).toBeDefined()
      expect(w?.total, `age ${age}`).toBe(1)
      expect(w?.[key], `age ${age} → ${key}`).toBe(1)
      const bucketSum = allBucketKeys.reduce((sum, k) => sum + (w?.[k] ?? 0), 0)
      expect(bucketSum, `age ${age} single bucket`).toBe(1)
    }
  })

  test('business basis counts age without weekends', () => {
    // Friday 12:00 JST to Monday 12:00 JST: 3 calendar days, 1 business day.
    const now = '2024-06-10T03:00:00.000Z'
    const rows = [baseRow({ pullRequestCreatedAt: '2024-06-07T03:00:00.000Z' })]
    const snapshotOf = (basis: 'business' | 'calendar') =>
      aggregateWeeklyOpenPRInventory(
        rows,
        '2024-06-10T00:00:00.000Z',
        now,
        'Asia/Tokyo',
        false,
        basis,
      ).weeks.find((w) => w.snapshotAt === now)
    expect(snapshotOf('calendar')?.days3to7).toBe(1)
    expect(snapshotOf('business')?.days1to3).toBe(1)
  })

  test('current incomplete week uses now as snapshot and counts at now', () => {
    const sinceDate = '2024-06-03T00:00:00.000Z'
    const now = '2024-06-05T15:00:00.000Z'
    const rows: OpenPRInventoryRawRow[] = [
      baseRow({
        pullRequestCreatedAt: '2024-06-03T10:00:00.000Z',
        mergedAt: null,
        closedAt: null,
      }),
    ]

    const { weeks } = aggregateWeeklyOpenPRInventory(rows, sinceDate, now, tz)
    expect(weeks).toHaveLength(1)
    expect(weeks[0]?.snapshotAt).toBe(now)
    expect(weeks[0]?.total).toBe(1)
    expect(weeks[0]?.inProgress).toBe(true)
  })

  test('only the current week is marked in progress', () => {
    const { weeks } = aggregateWeeklyOpenPRInventory(
      [],
      '2024-05-20T00:00:00.000Z',
      '2024-06-05T15:00:00.000Z',
      tz,
    )
    expect(weeks.map((w) => w.inProgress)).toEqual([false, false, true])
  })

  test('a past week ends at local Sunday midnight across a DST change', () => {
    // Los Angeles springs forward on Sunday 2026-03-08: the week of
    // Monday 03-02 starts in PST (-8) and ends in PDT (-7).
    const { weeks } = aggregateWeeklyOpenPRInventory(
      [],
      '2026-03-02T08:00:00.000Z',
      '2026-03-11T12:00:00.000Z',
      'America/Los_Angeles',
    )
    expect(weeks[0]?.snapshotAt).toBe('2026-03-09T06:59:59.999Z')
  })

  test('empty rows still yields weeks with zeros', () => {
    const sinceDate = '2024-06-01T00:00:00.000Z'
    const now = '2024-06-15T12:00:00.000Z'
    const { weeks } = aggregateWeeklyOpenPRInventory([], sinceDate, now, tz)
    expect(weeks.length).toBeGreaterThan(0)
    for (const w of weeks) {
      expect(w.total).toBe(0)
    }
  })

  test('unreviewedOnly filters by snapshot-time review status', () => {
    const sinceDate = '2024-06-01T00:00:00.000Z'
    const now = '2024-06-16T23:59:59.999Z'
    const rows: OpenPRInventoryRawRow[] = [
      baseRow({
        number: 1,
        pullRequestCreatedAt: '2024-06-03T10:00:00.000Z',
        firstReviewedAt: '2024-06-10T12:00:00.000Z',
      }),
      baseRow({
        number: 2,
        pullRequestCreatedAt: '2024-06-05T10:00:00.000Z',
        firstReviewedAt: null,
      }),
    ]

    const result = aggregateWeeklyOpenPRInventory(
      rows,
      sinceDate,
      now,
      tz,
      true,
    )

    const week1 = result.weeks.find((w) => w.weekLabel === 'Jun 3')
    expect(week1?.total).toBe(2)

    const week2 = result.weeks.find((w) => w.weekLabel === 'Jun 10')
    expect(week2?.total).toBe(1)
  })

  test('sinceDate after now yields empty weeks', () => {
    const { weeks } = aggregateWeeklyOpenPRInventory(
      [],
      '2025-01-01T00:00:00.000Z',
      '2024-01-01T00:00:00.000Z',
      tz,
    )
    expect(weeks).toEqual([])
  })
})
