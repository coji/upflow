import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { locales } from '~/app/paraglide/runtime'
import { negotiateLocale, toLocale } from './locale'
import { SUPPORTED_LANGUAGES } from './pr-size-prompt'

describe('toLocale', () => {
  test.each([
    ['ja', 'ja'],
    ['en', 'en'],
    ['fr', 'en'],
    ['', 'en'],
    [null, 'en'],
    [undefined, 'en'],
  ])('%s -> %s', (value, expected) => {
    expect(toLocale(value)).toBe(expected)
  })
})

describe('negotiateLocale', () => {
  test.each([
    [null, 'en'],
    ['', 'en'],
    ['ja', 'ja'],
    ['ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7', 'ja'],
    ['en-US,en;q=0.9,ja;q=0.8', 'en'],
    ['fr-FR,fr;q=0.9,ja;q=0.5', 'ja'],
    ['en;q=0.5,ja;q=0.8', 'ja'],
    ['ja;q=0,en', 'en'],
    ['fr, de', 'en'],
    ['*', 'en'],
  ])('%s -> %s', (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected)
  })
})

describe('message catalogs', () => {
  const read = (locale: string) =>
    Object.keys(
      JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')) as object,
    ).sort()

  test('the organization language setting offers exactly the UI locales', () => {
    expect([...locales].sort()).toEqual([...SUPPORTED_LANGUAGES].sort())
  })

  test('every locale defines the same messages', () => {
    const base = read('en')
    for (const locale of locales) {
      expect(read(locale), locale).toEqual(base)
    }
  })
})
