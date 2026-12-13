import { describe, expect, test } from 'vitest'
import { isNavUrlActive } from './nav-active'

const cycleTime = '/acme/analysis/cycle-time'
const releases = '/acme/analysis/cycle-time?basis=release'
const reviews = '/acme/analysis/reviews'
const all = [cycleTime, releases, reviews]

describe('isNavUrlActive', () => {
  test('lights the plain link on the merge view, even with other params', () => {
    const location = { pathname: cycleTime, search: '?period=6' }
    expect(isNavUrlActive(location, cycleTime, all)).toBe(true)
    expect(isNavUrlActive(location, releases, all)).toBe(false)
  })

  test('lights only the release link on the release view', () => {
    const location = { pathname: cycleTime, search: '?period=6&basis=release' }
    expect(isNavUrlActive(location, releases, all)).toBe(true)
    expect(isNavUrlActive(location, cycleTime, all)).toBe(false)
  })

  test('needs the same path', () => {
    const location = { pathname: '/acme/analysis/reviews', search: '' }
    expect(isNavUrlActive(location, reviews, all)).toBe(true)
    expect(isNavUrlActive(location, cycleTime, all)).toBe(false)
    expect(
      isNavUrlActive(
        { pathname: '/acme/analysis/reviews/extra', search: '' },
        reviews,
        all,
      ),
    ).toBe(false)
  })
})
