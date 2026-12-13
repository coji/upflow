import { describe, expect, test } from 'vitest'
import { getConnectionStatus } from './connection-status'

describe('getConnectionStatus', () => {
  test('no integration is not connected', () => {
    expect(getConnectionStatus(undefined, [])).toEqual({ kind: 'none' })
  })

  test('a token method without a token is not connected', () => {
    expect(
      getConnectionStatus({ method: 'token', hasToken: false }, []),
    ).toEqual({ kind: 'none' })
  })

  test('a saved token', () => {
    expect(
      getConnectionStatus({ method: 'token', hasToken: true }, []),
    ).toEqual({ kind: 'token' })
  })

  test('GitHub App counts accounts and suspended ones', () => {
    expect(
      getConnectionStatus({ method: 'github_app', hasToken: false }, [
        { suspendedAt: null },
        { suspendedAt: '2026-12-01T00:00:00Z' },
      ]),
    ).toEqual({ kind: 'github_app', accounts: 2, suspended: 1 })
  })

  test('GitHub App with no installation left needs reconnecting', () => {
    expect(
      getConnectionStatus({ method: 'github_app', hasToken: true }, []),
    ).toEqual({ kind: 'reconnect_required' })
  })
})
