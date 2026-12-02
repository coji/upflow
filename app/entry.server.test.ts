import { describe, expect, it, vi } from 'vitest'

const sentryHandleError = vi.hoisted(() => vi.fn())

vi.mock('~/app/libs/dotenv.server', () => ({}))

vi.mock('@sentry/react-router', () => ({
  createSentryHandleError: () => sentryHandleError,
  createSentryServerInstrumentation: () => ({}),
  wrapSentryHandleRequest: (fn: unknown) => fn,
}))

const { handleError } = await import('~/app/entry.server')

const routeErrorResponse = (status: number) => ({
  status,
  statusText: 'Error',
  internal: true,
  data: 'Error',
  error: new Error('internal'),
})

const ctx = {
  request: new Request('http://localhost/'),
} as Parameters<typeof handleError>[1]

describe('handleError', () => {
  it.each([404, 400])(
    'does not report route error responses with status %i',
    (status) => {
      sentryHandleError.mockClear()
      handleError(routeErrorResponse(status), ctx)
      expect(sentryHandleError).not.toHaveBeenCalled()
    },
  )

  it('does not report a thrown 404 Response', () => {
    sentryHandleError.mockClear()
    handleError(new Response(null, { status: 404 }), ctx)
    expect(sentryHandleError).not.toHaveBeenCalled()
  })

  it('reports route error responses with other statuses', () => {
    sentryHandleError.mockClear()
    handleError(routeErrorResponse(500), ctx)
    expect(sentryHandleError).toHaveBeenCalledOnce()
  })

  it('reports ordinary errors', () => {
    sentryHandleError.mockClear()
    handleError(new Error('boom'), ctx)
    expect(sentryHandleError).toHaveBeenCalledOnce()
  })
})
