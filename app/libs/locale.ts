import {
  baseLocale,
  isLocale,
  overwriteGetLocale,
  type Locale,
} from '~/app/paraglide/runtime'

export type { Locale }
export { getLocale } from '~/app/paraglide/runtime'

/** Narrows an organization's `language` setting to a supported locale. */
export function toLocale(value: string | null | undefined): Locale {
  return value && isLocale(value) ? value : baseLocale
}

/**
 * Picks the best supported locale from an `Accept-Language` header.
 * Used for pages outside an organization (login, no-org, admin).
 */
export function negotiateLocale(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return baseLocale
  const ranked = acceptLanguage
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
      const quality = q ? Number(q.slice(2)) : 1
      return {
        language: tag.trim().toLowerCase().split('-')[0],
        quality: Number.isFinite(quality) ? quality : 0,
        index,
      }
    })
    .filter((entry) => entry.language && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
  for (const { language } of ranked) {
    if (isLocale(language)) return language
  }
  return baseLocale
}

/**
 * Browser-side locale. The server resolves the locale per request
 * (see `locale.server.ts`); the browser follows what the server rendered:
 * `entry.client.tsx` seeds it from `<html lang>` before hydration and the
 * root `Layout` keeps it in sync with the root loader on navigation.
 */
let clientLocale: Locale = baseLocale

export function setClientLocale(locale: Locale) {
  if (typeof window === 'undefined') return
  clientLocale = locale
}

if (typeof window !== 'undefined') {
  overwriteGetLocale(() => clientLocale)
}
