import { zx } from '@coji/zodix/v4'
import { Link, Outlet, href, useLocation } from 'react-router'
import { z } from 'zod'
import { cn } from '~/app/libs/utils'
import { orgContext } from '~/app/middleware/context'
import type { Route } from './+types/_layout'
import { getActiveRepositoryTab } from './+functions/active-tab'
import { getRepository } from './queries.server'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (
    data: Awaited<ReturnType<typeof loader>>,
    params: { orgSlug: string; repository: string },
  ) => ({
    label: `${data.repository.owner}/${data.repository.repo}`,
    to: href('/:orgSlug/settings/repositories/:repository', {
      orgSlug: params.orgSlug,
      repository: params.repository,
    }),
  }),
}

export const loader = async ({ params, context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })

  const repository = await getRepository(organization.id, repositoryId)
  if (!repository) {
    throw new Response(m.not_found_repository(), { status: 404 })
  }

  return { organization, repositoryId, repository }
}

export default function RepositoryLayout({
  loaderData: { organization, repository },
}: Route.ComponentProps) {
  const { pathname } = useLocation()
  const params = { orgSlug: organization.slug, repository: repository.id }
  const base = href('/:orgSlug/settings/repositories/:repository', params)
  const activeTab = getActiveRepositoryTab(pathname, base)
  const tabs = [
    { id: 'pulls', label: m.repos_pull_requests(), to: base },
    {
      id: 'streams',
      label: m.streams_title(),
      to: href('/:orgSlug/settings/repositories/:repository/streams', params),
    },
    {
      id: 'settings',
      label: m.settings_title(),
      to: href('/:orgSlug/settings/repositories/:repository/settings', params),
    },
  ] as const
  const repoName = `${repository.owner}/${repository.repo}`

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="min-w-0 space-y-2">
        <h1
          className="truncate text-2xl font-bold tracking-tight"
          title={repoName}
        >
          {repoName}
        </h1>
        <nav aria-label={repoName} className="border-b">
          <ul className="-mb-px flex gap-4 overflow-x-auto">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab
              return (
                <li key={tab.to}>
                  <Link
                    to={tab.to}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'inline-block border-b-2 px-1 py-2 text-sm whitespace-nowrap transition-colors',
                      isActive
                        ? 'border-foreground text-foreground font-medium'
                        : 'text-muted-foreground hover:text-foreground border-transparent',
                    )}
                  >
                    {tab.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
      <Outlet />
    </div>
  )
}
