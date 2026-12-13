import { describe, expect, test } from 'vitest'
import { timezoneKeywords } from './timezone-keywords'

describe('timezoneKeywords', () => {
  test('every place in the id is a keyword, with spaces for underscores', () => {
    expect(timezoneKeywords('America/Argentina/Buenos_Aires')).toEqual([
      'America',
      'Argentina',
      'Buenos Aires',
    ])
    expect(timezoneKeywords('UTC')).toEqual(['UTC'])
  })
})
