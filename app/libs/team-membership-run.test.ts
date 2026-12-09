import { describe, expect, test } from 'vitest'
import { membershipRun, membershipSince } from './team-membership-run'

const row = (
  id: string,
  effectiveFrom: string | null,
  effectiveTo: string | null,
  overrides: Partial<{ teamId: string; login: string }> = {},
) => ({
  id,
  teamId: 't1',
  login: 'alice',
  effectiveFrom,
  effectiveTo,
  ...overrides,
})

describe('membershipRun', () => {
  test('follows rows that end where the next one starts, latest first', () => {
    const rows = [
      row('a', '2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z'),
      row('b', '2026-06-01T00:00:00Z', '2026-12-01T00:00:00Z'),
      row('c', '2026-12-01T00:00:00Z', null),
    ]
    expect(membershipRun(rows, rows[2]).map((r) => r.id)).toEqual([
      'c',
      'b',
      'a',
    ])
    expect(membershipSince(rows, rows[2])).toBe('2026-01-01T00:00:00Z')
  })

  test('stops at a gap, another team, another person or an empty row', () => {
    const current = row('c', '2026-12-01T00:00:00Z', null)
    const rows = [
      row('gap', '2026-01-01T00:00:00Z', '2026-11-01T00:00:00Z'),
      row('team', '2026-01-01T00:00:00Z', '2026-12-01T00:00:00Z', {
        teamId: 't2',
      }),
      row('person', '2026-01-01T00:00:00Z', '2026-12-01T00:00:00Z', {
        login: 'bob',
      }),
      row('empty', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z'),
      current,
    ]
    expect(membershipRun(rows, current).map((r) => r.id)).toEqual(['c'])
    expect(membershipSince(rows, current)).toBe('2026-12-01T00:00:00Z')
  })

  test('matches the login without case and ends at a row with no start', () => {
    const rows = [
      row('a', null, '2026-06-01T00:00:00Z', { login: 'Alice' }),
      row('b', '2026-06-01T00:00:00Z', null),
    ]
    expect(membershipRun(rows, rows[1]).map((r) => r.id)).toEqual(['b', 'a'])
    expect(membershipSince(rows, rows[1])).toBeNull()
  })
})
