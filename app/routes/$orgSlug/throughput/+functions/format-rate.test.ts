import { describe, expect, test } from 'vitest'
import { formatRate } from './format-rate'

describe('formatRate', () => {
  test('drops a trailing .0 so 100% fits a phone-width card', () => {
    expect(formatRate(100)).toBe('100%')
    expect(formatRate(0)).toBe('0%')
    expect(formatRate(49.96)).toBe('50%')
  })
  test('keeps one decimal otherwise', () => {
    expect(formatRate(66.666)).toBe('66.7%')
    expect(formatRate(12.34)).toBe('12.3%')
  })
})
