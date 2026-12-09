import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, test, vi } from 'vitest'

const requireSuperAdmin = vi.fn()
vi.mock('~/app/services/auth.server', () => ({ requireSuperAdmin }))

const { superAdminMiddleware } = await import('./super-admin')

type MiddlewareArgs = Parameters<typeof superAdminMiddleware>[0]
const args = {
  request: new Request('http://localhost/admin.data'),
} as MiddlewareArgs

describe('superAdminMiddleware', () => {
  test('rejects before running the route when not a superadmin', async () => {
    const denied = new Response(null, { status: 302 })
    requireSuperAdmin.mockRejectedValueOnce(denied)
    const next = vi.fn()

    await expect(superAdminMiddleware(args, next)).rejects.toBe(denied)
    expect(next).not.toHaveBeenCalled()
  })

  test('runs the route for a superadmin', async () => {
    requireSuperAdmin.mockResolvedValueOnce({ user: { role: 'admin' } })
    const next = vi.fn().mockResolvedValue(new Response('ok'))

    await superAdminMiddleware(args, next)
    expect(next).toHaveBeenCalledOnce()
  })

  test('is attached to the /admin layout so it guards every child route', () => {
    const layoutSource = readFileSync(
      path.resolve(import.meta.dirname, '../routes/admin/_layout.tsx'),
      'utf-8',
    )
    expect(layoutSource).toMatch(
      /export const middleware = \[[^\]]*\bsuperAdminMiddleware\b[^\]]*\]/,
    )
  })
})
