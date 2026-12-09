import type { AuthConfig } from '@coji/durably'
import { getSession, getUserOrganizations } from '~/app/services/auth.server'
import { isOrgAdmin } from '~/app/libs/member-role'

interface DurablyAuthContext {
  userId: string
  orgIds: Set<string>
}

interface DurablyAuthDeps {
  getSession: (
    request: Request,
  ) => Promise<{ user: { id: string } } | null | undefined>
  getUserOrganizations: typeof getUserOrganizations
}

export const createDurablyAuth = (
  deps: DurablyAuthDeps = { getSession, getUserOrganizations },
): AuthConfig<DurablyAuthContext> => ({
  authenticate: async (request) => {
    const session = await deps.getSession(request)
    if (!session) {
      throw new Response('Unauthorized', { status: 401 })
    }
    const orgs = await deps.getUserOrganizations(session.user.id)
    return {
      userId: session.user.id,
      orgIds: new Set(orgs.filter((o) => isOrgAdmin(o.role)).map((o) => o.id)),
    }
  },

  onTrigger: () => {
    throw new Response('Forbidden', { status: 403 })
  },

  onRunAccess: (ctx, run) => {
    const orgId = run.labels?.organizationId
    if (!orgId || !ctx.orgIds.has(orgId)) {
      throw new Response('Forbidden', { status: 403 })
    }
  },

  scopeRuns: (ctx, filter) => {
    const requestedOrgId = filter.labels?.organizationId
    if (!requestedOrgId) {
      throw new Response('Bad Request: organizationId label is required', {
        status: 400,
      })
    }
    if (!ctx.orgIds.has(requestedOrgId)) {
      throw new Response('Forbidden', { status: 403 })
    }
    return filter
  },
})
