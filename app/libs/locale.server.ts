import { AsyncLocalStorage } from 'node:async_hooks'
import { baseLocale, overwriteGetLocale } from '~/app/paraglide/runtime'
import type { Locale } from './locale'

const storage = new AsyncLocalStorage<Locale>()

overwriteGetLocale(() => storage.getStore() ?? baseLocale)

export function runWithLocale<T>(locale: Locale, fn: () => T): T {
  return storage.run(locale, fn)
}
