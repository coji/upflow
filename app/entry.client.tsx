import * as Sentry from '@sentry/react-router'
import { startTransition, StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { HydratedRouter } from 'react-router/dom'
import { setClientLocale, toLocale } from '~/app/libs/locale'

function parseSampleRate(raw: string | undefined): number {
  if (raw === undefined || raw === '') return 0
  const n = Number(raw)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}

const dsn = import.meta.env.VITE_SENTRY_DSN
if (dsn) {
  Sentry.init({
    dsn,
    integrations: [],
    tracesSampleRate: parseSampleRate(
      import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE,
    ),
  })
}

// The ui-sdk agent bridge must exist before components mount. Only builds made
// for local checks expose it, so production bundles never load it.
if (import.meta.env.DEV || import.meta.env.VITE_EXPOSE_UI_AGENT === '1') {
  const { createAgent } = await import('@ui-sdk/react/agent')
  window.__uiAgent = createAgent()
}

// Render in the locale the server rendered, before the first message call.
setClientLocale(toLocale(document.documentElement.lang))

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  )
})
