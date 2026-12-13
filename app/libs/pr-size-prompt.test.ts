import { describe, expect, test } from 'vitest'
import {
  buildOutputLanguageSection,
  SIZE_DEFINITIONS,
  SIZE_LEVELS,
} from './pr-size-prompt'

describe('SIZE_DEFINITIONS', () => {
  test('lists every size in order with its summary and examples', () => {
    const blocks = SIZE_DEFINITIONS.split('\n\n')
    expect(blocks.slice(1)).toEqual([
      `XS — ${SIZE_LEVELS.XS.summary}\n  Examples: ${SIZE_LEVELS.XS.examples}`,
      `S — ${SIZE_LEVELS.S.summary}\n  Examples: ${SIZE_LEVELS.S.examples}`,
      `M — ${SIZE_LEVELS.M.summary}\n  Examples: ${SIZE_LEVELS.M.examples}`,
      `L — ${SIZE_LEVELS.L.summary}\n  Examples: ${SIZE_LEVELS.L.examples}`,
      `XL — ${SIZE_LEVELS.XL.summary}\n  Examples: ${SIZE_LEVELS.XL.examples}`,
    ])
  })
})

describe('buildOutputLanguageSection', () => {
  test('returns empty string when language is undefined', () => {
    expect(buildOutputLanguageSection(undefined)).toBe('')
  })

  test('returns empty string when language is "en" (default)', () => {
    expect(buildOutputLanguageSection('en')).toBe('')
  })

  test('returns Japanese instruction for "ja"', () => {
    const result = buildOutputLanguageSection('ja')
    expect(result).toContain('<output_language>')
    expect(result).toContain('Japanese')
  })

  test('uses custom subject', () => {
    const result = buildOutputLanguageSection('ja', 'the "reason" field')
    expect(result).toContain('the "reason" field')
  })

  test('falls back to English for unknown language code', () => {
    const result = buildOutputLanguageSection('fr')
    expect(result).toContain('English')
  })
})
