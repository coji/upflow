import { negotiateLocale } from '~/app/libs/locale'
import { runWithLocale } from '~/app/libs/locale.server'
import type { Route } from '../+types/root'

/**
 * Default locale for every request, from the browser's Accept-Language.
 * Org routes override it with the organization's setting
 * (see `orgMemberMiddleware`).
 */
export const localeMiddleware: Route.MiddlewareFunction = ({ request }, next) =>
  runWithLocale(negotiateLocale(request.headers.get('accept-language')), next)
