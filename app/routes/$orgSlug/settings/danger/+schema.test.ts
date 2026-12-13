import { describe, expect, test } from 'vitest'
import { createDeleteOrganizationSchema, isDeleteConfirmed } from './+schema'

describe('isDeleteConfirmed', () => {
  test('needs the exact slug', () => {
    expect(isDeleteConfirmed('techtalk', 'techtalk')).toBe(true)
    expect(isDeleteConfirmed('  techtalk ', 'techtalk')).toBe(true)
    expect(isDeleteConfirmed('TechTalk', 'techtalk')).toBe(false)
    expect(isDeleteConfirmed('techtalk2', 'techtalk')).toBe(false)
    expect(isDeleteConfirmed('xx techtalk', 'techtalk')).toBe(false)
    expect(isDeleteConfirmed('', 'techtalk')).toBe(false)
  })
})

describe('createDeleteOrganizationSchema', () => {
  test('rejects text that only contains the slug', () => {
    const schema = createDeleteOrganizationSchema('techtalk')
    expect(
      schema.safeParse({ organizationId: 'o1', confirm: 'techtalk' }).success,
    ).toBe(true)
    expect(
      schema.safeParse({ organizationId: 'o1', confirm: 'delete techtalk now' })
        .success,
    ).toBe(false)
  })
})
