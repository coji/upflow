import { describe, expect, test } from 'vitest'
import { heatBackground } from './stage-config'

describe('heatBackground', () => {
  test('scales with the column max', () => {
    expect(heatBackground('review', 4, 4)).toBe(
      'color-mix(in oklab, var(--color-chart-1) 45%, transparent)',
    )
    expect(heatBackground('review', 2, 4)).toBe(
      'color-mix(in oklab, var(--color-chart-1) 23%, transparent)',
    )
  })

  test('no color without a value or a positive max', () => {
    expect(heatBackground('coding', null, 4)).toBeUndefined()
    expect(heatBackground('coding', 0, 0)).toBeUndefined()
  })
})
