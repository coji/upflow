import { describe, expect, test } from 'vitest'
import { runWithLocale } from './locale.server'
import { periodLabel } from './period-label'

describe('periodLabel', () => {
  test('names months, one year and all time in English', async () => {
    const labels = await runWithLocale('en', async () =>
      [1, 3, 12, 'all' as const].map(periodLabel),
    )
    expect(labels).toEqual(['1 month', '3 months', '1 year', 'All time'])
  })

  test('names months, one year and all time in Japanese', async () => {
    const labels = await runWithLocale('ja', async () =>
      [1, 6, 12, 'all' as const].map(periodLabel),
    )
    expect(labels).toEqual(['1 か月', '6 か月', '1 年', '全期間'])
  })
})
