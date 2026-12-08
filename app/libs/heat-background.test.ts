import { describe, expect, test } from 'vitest'
import { heatBackground } from './heat-background'

describe('heatBackground', () => {
  test('scales with the column max', () => {
    expect(heatBackground('var(--c)', 4, 4)).toBe(
      'color-mix(in oklab, var(--c) 45%, transparent)',
    )
    expect(heatBackground('var(--c)', 2, 4)).toBe(
      'color-mix(in oklab, var(--c) 23%, transparent)',
    )
  })

  test('no color without a value or a positive max', () => {
    expect(heatBackground('var(--c)', null, 4)).toBeUndefined()
    expect(heatBackground('var(--c)', 0, 0)).toBeUndefined()
  })
})
