import { describe, expect, test } from 'vitest'
import { toSheetId } from './sheet-id'

describe('toSheetId', () => {
  test('takes the ID out of a sheet URL copied from the browser', () => {
    expect(
      toSheetId(
        'https://docs.google.com/spreadsheets/d/1AbC_d-EF2/edit?gid=0#gid=0',
      ),
    ).toBe('1AbC_d-EF2')
  })

  test('keeps an ID that was pasted alone', () => {
    expect(toSheetId('1AbC_d-EF2')).toBe('1AbC_d-EF2')
  })
})
