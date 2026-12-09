import { AsyncLocalStorage } from 'node:async_hooks'
import { baseLocale, overwriteGetLocale } from '~/app/paraglide/runtime'
import type { Locale } from './locale'

/**
 * Request-scoped locale on the server. Middleware wraps `next()` in
 * `runWithLocale`, so loaders, actions and the SSR render of that request
 * see the same locale through `getLocale()` without leaking into
 * concurrent requests.
 */
const storage = new AsyncLocalStorage<Locale>()

overwriteGetLocale(() => storage.getStore() ?? baseLocale)

export function runWithLocale<T>(locale: Locale, fn: () => T): T {
  return storage.run(locale, fn)
}
