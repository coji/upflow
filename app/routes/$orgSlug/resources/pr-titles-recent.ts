import { data } from 'react-router'
import { isOrgAdmin } from '~/app/libs/member-role'
import { orgContext } from '~/app/middleware/context'
import { orgAdminMiddleware } from '~/app/middleware/org-admin'
import { listRecentPullRequestTitles } from '~/app/services/pr-title-filter-queries.server'
import type { Route } from './+types/pr-titles-recent'

export const middleware = [orgAdminMiddleware]

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  if (!isOrgAdmin(membership.role)) {
    throw data({ error: 'forbidden' }, { status: 403 })
  }

  const daysParam = Number(url.searchParams.get('days') ?? '90')
  const days = Number.isFinite(daysParam)
    ? Math.max(1, Math.min(180, Math.floor(daysParam)))
    : 90

  const titles = await listRecentPullRequestTitles(organization.id, days)

  return data({ titles, days }, { headers: { 'Cache-Control': 'no-store' } })
}
