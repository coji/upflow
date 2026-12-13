import { describe, expect, test } from 'vitest'
import type { OrganizationSettingsInput } from '../+schema'
import { hasOrganizationSettingsChanges } from './settings-changes'

const saved: OrganizationSettingsInput = {
  name: 'Acme',
  releaseDetectionMethod: 'tags',
  releaseDetectionKey: '^v',
  isActive: 1,
  timezone: 'Asia/Tokyo',
  language: 'ja',
  durationBasis: 'business',
}

describe('hasOrganizationSettingsChanges', () => {
  test('saving the same values is not a change', () => {
    expect(hasOrganizationSettingsChanges(saved, { ...saved })).toBe(false)
  })

  test.each([
    ['name', { name: 'Acme Inc' }],
    ['release key', { releaseDetectionKey: '^release-' }],
    ['scheduled sync', { isActive: 0 as const }],
    ['timezone', { timezone: 'UTC' }],
    ['duration basis', { durationBasis: 'calendar' as const }],
  ])('a different %s is a change', (_, diff) => {
    expect(hasOrganizationSettingsChanges(saved, { ...saved, ...diff })).toBe(
      true,
    )
  })
})
