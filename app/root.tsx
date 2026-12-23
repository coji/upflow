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
import { toast } from '~/app/components/ui/toaster'
import { match } from 'ts-pattern'
import { Button, Toaster } from '~/app/components/ui'
import { getErrorMessage } from '~/app/libs/error-message'
import { getLocale, setClientLocale } from '~/app/libs/locale'
import { localeMiddleware } from '~/app/middleware/locale'
import { installZodErrorMap } from '~/app/libs/zod-error-map'
import { m } from '~/app/paraglide/messages'
import type { Route } from './+types/root'
import { AppLoadingProgress } from './components'
import './styles/globals.css'

// root はサーバーでもブラウザでもどの route より先に読まれるので、ここで 1 回入れる
installZodErrorMap()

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
  const locale =
    useRouteLoaderData<typeof loader>('root')?.locale ?? getLocale()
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
        <>
          <Toaster />
          <AppLoadingProgress />
          {children}
        </>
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

  if (isRouteErrorResponse(error) && error.status === 429) {
    return (
      <main className="space-y-4 p-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">
            {m.error_too_many_requests_title()}
          </h1>
          <p>{error.data}</p>
        </div>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {m.error_reload()}
        </Button>
      </main>
    )
  }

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
