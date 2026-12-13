import { describe, expect, test } from 'vitest'
import { organizationSettingsSchema } from './+schema'

const base = {
  name: 'TechTalk',
  timezone: 'Asia/Tokyo',
  language: 'ja',
  durationBasis: 'business',
}

describe('organizationSettingsSchema', () => {
  test('rejects an invalid tag regular expression on the key field', () => {
    const result = organizationSettingsSchema.safeParse({
      ...base,
      releaseDetectionMethod: 'tags',
      releaseDetectionKey: 'v[',
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.path)).toEqual([
      ['releaseDetectionKey'],
    ])
  })

  test('accepts a valid tag pattern, and any text for a branch', () => {
    expect(
      organizationSettingsSchema.safeParse({
        ...base,
        releaseDetectionMethod: 'tags',
        releaseDetectionKey: '^v\\d+',
      }).success,
    ).toBe(true)
    expect(
      organizationSettingsSchema.safeParse({
        ...base,
        releaseDetectionMethod: 'branch',
        releaseDetectionKey: 'release[',
      }).success,
    ).toBe(true)
  })
})
