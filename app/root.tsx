import * as Sentry from '@sentry/react-router'
import { useEffect } from 'react'
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  data,
  isRouteErrorResponse,
  useRouteError,
  useRouteLoaderData,
} from 'react-router'
import { getToast } from 'remix-toast'
import { toast } from 'sonner'
import { match } from 'ts-pattern'
import { Toaster } from '~/app/components/ui'
import { TooltipProvider } from '~/app/components/ui/tooltip'
import { getErrorMessage } from '~/app/libs/error-message'
import { getLocale, setClientLocale } from '~/app/libs/locale'
import { localeMiddleware } from '~/app/middleware/locale'
import { m } from '~/app/paraglide/messages'
import type { Route } from './+types/root'
import { AppLoadingProgress } from './components'
import './styles/globals.css'

export const meta: Route.MetaFunction = () => [
  { title: 'Upflow' },
  { name: 'description', content: 'Cycletime metrics reports.' },
]

export const middleware: Route.MiddlewareFunction[] = [localeMiddleware]

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { toast: toastData, headers } = await getToast(request)
  return data({ toastData, locale: getLocale() }, { headers })
}

export const Layout = ({ children }: { children: React.ReactNode }) => {
  // Falls back to the locale the browser was seeded with (entry.client.tsx)
  // when the root loader has no data, e.g. while rendering an error.
  const locale =
    useRouteLoaderData<typeof loader>('root')?.locale ?? getLocale()
  // Keep message functions in the browser on the locale the server used.
  setClientLocale(locale)
  return (
    <html lang={locale}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <TooltipProvider>
          <Toaster />
          <AppLoadingProgress />
          {children}
        </TooltipProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App({
  loaderData: { toastData },
}: Route.ComponentProps) {
  useEffect(() => {
    if (toastData) {
      const toastFn = match(toastData.type)
        .with('success', () => toast.success)
        .with('error', () => toast.error)
        .with('info', () => toast.info)
        .with('warning', () => toast.warning)
        .exhaustive()
      toastFn(toastData.message, {
        duration: toastData.duration,
        description: toastData.description,
      })
    }
  }, [toastData])

  return <Outlet />
}

export function ErrorBoundary() {
  const error = useRouteError()

  useEffect(() => {
    if (error instanceof Error) {
      Sentry.captureException(error)
    }
  }, [error])

  if (isRouteErrorResponse(error)) {
    return (
      <main className="p-8">
        <h1 className="text-2xl font-bold">
          {error.status} {error.statusText}
        </h1>
        <p>{error.data}</p>
      </main>
    )
  }

  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{m.error_title()}</h1>
      <p>{getErrorMessage(error)}</p>
    </main>
  )
}
