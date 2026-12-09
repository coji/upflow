import { describe, expect, test } from 'vitest'
import { m } from '~/app/paraglide/messages'
import { getLocale } from './locale'
import { runWithLocale } from './locale.server'

describe('runWithLocale', () => {
  test('falls back to the base locale outside a request', () => {
    expect(getLocale()).toBe('en')
    expect(m.sign_out()).toBe('Sign Out')
  })

  test('keeps concurrent requests on their own locale', async () => {
    const render = (locale: 'en' | 'ja') =>
      runWithLocale(locale, async () => {
        await new Promise((resolve) => setTimeout(resolve, 5))
        return [getLocale(), m.sign_out()]
      })
    const [ja, en] = await Promise.all([render('ja'), render('en')])
    expect(ja).toEqual(['ja', 'ログアウト'])
    expect(en).toEqual(['en', 'Sign Out'])
  })

  test('an inner scope overrides the outer one', () => {
    const result = runWithLocale('en', () =>
      runWithLocale('ja', () => getLocale()),
    )
    expect(result).toBe('ja')
  })
})
