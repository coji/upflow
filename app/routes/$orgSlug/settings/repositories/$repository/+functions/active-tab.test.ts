import { describe, expect, test } from 'vitest'
import { getActiveRepositoryTab } from './active-tab'

const base = '/acme/settings/repositories/r1'

describe('getActiveRepositoryTab', () => {
  test.each([
    [base, 'pulls'],
    [`${base}/`, 'pulls'],
    [`${base}/42`, 'pulls'],
    [`${base}/streams`, 'streams'],
    [`${base}/settings`, 'settings'],
    [`${base}/settings/`, 'settings'],
  ] as const)('%s -> %s', (path, tab) => {
    expect(getActiveRepositoryTab(path, base)).toBe(tab)
  })

  test('a path outside the repository has no tab', () => {
    expect(
      getActiveRepositoryTab('/acme/settings/repositories/r10', base),
    ).toBe(null)
    expect(getActiveRepositoryTab('/acme/settings/teams', base)).toBe(null)
  })

  test('a PR numbered like a tab prefix still belongs to the PR list', () => {
    expect(getActiveRepositoryTab(`${base}/settingsx`, base)).toBe('pulls')
  })
})
