import { describe, expect, test } from 'vitest'
import { exportSettingsSchema } from './+schema'

describe('exportSettingsSchema sheetId', () => {
  test('a pasted sheet URL is saved as the sheet ID', () => {
    const result = exportSettingsSchema.parse({
      sheetId: ' https://docs.google.com/spreadsheets/d/1AbC_d-EF2/edit#gid=0 ',
    })
    expect(result.sheetId).toBe('1AbC_d-EF2')
  })

  test('a blank sheet ID is an error', () => {
    expect(exportSettingsSchema.safeParse({ sheetId: '  ' }).success).toBe(
      false,
    )
  })
})
