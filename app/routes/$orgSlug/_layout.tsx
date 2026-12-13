import type { DurationBasisLoaderData } from '~/app/hooks/use-duration-basis'
import type { TimezoneLoaderData } from '~/app/hooks/use-timezone'
import { useCallback, useState } from 'react'
import { Outlet, href, useMatches } from 'react-router'
import { AppSidebar } from '~/app/components/layout/app-sidebar'
import { Header } from '~/app/components/layout/header'
import { Main } from '~/app/components/layout/main'
import { MAIN_CONTENT_ID, SkipLink } from '~/app/components/layout/skip-link'
import { SidebarProvider } from '~/app/components/ui/sidebar'
import { useBreadcrumbs } from '~/app/hooks/use-breadcrumbs'
import { getUserOrganizations } from '~/app/services/auth.server'
import { isOrgAdmin } from '~/app/libs/member-role'
import { cn } from '~/app/libs/utils'
import {
  durationBasisContext,
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { orgMemberMiddleware } from '~/app/middleware/org-member'
import { PRHideByTitleFilterContext } from '~/app/routes/$orgSlug/+components/hide-prs-by-title-menu'
import { PrTitleFilterSheet } from '~/app/routes/$orgSlug/+components/pr-title-filter-sheet'
import { listTeams } from '~/app/services/team-queries.server'
import type { Route } from './+types/_layout'

export interface RouteHandle {
  breadcrumb?: (
    data?: unknown,
    params?: Record<string, string>,
  ) => { label: string; to?: string }
  headerFixed?: boolean
  mainFixed?: boolean
}

export const meta = ({ loaderData }: Route.MetaArgs) => [
  { title: `${loaderData?.organization.name} - Upflow` },
]

export const handle = {
  breadcrumb: (
    data: Awaited<ReturnType<typeof loader>>,
    params: { orgSlug: string },
  ) => ({
    label: data.organization.name,
    to: href('/:orgSlug', { orgSlug: params.orgSlug }),
  }),
}

export const middleware = [orgMemberMiddleware]

export const loader = async ({ request, context }: Route.LoaderArgs) => {
  const { user, organization, membership } = context.get(orgContext)
  const timezone = context.get(timezoneContext)
  const durationBasis = context.get(durationBasisContext)
  const selectedTeamId = context.get(teamContext)
  const organizations = await getUserOrganizations(user.id)

  const cookieHeader = request.headers.get('Cookie') ?? ''
  const sidebarState = cookieHeader
    .split('; ')
    .find((c) => c.startsWith('sidebar_state='))
    ?.split('=')[1]
  const defaultOpen = sidebarState !== 'false'

  const teams = await listTeams(organization.id)

  const data = {
    user,
    organization,
    membership,
    organizations,
    defaultOpen,
    timezone,
    durationBasis,
    teams,
    selectedTeamId,
    isAdmin: isOrgAdmin(membership.role),
  }
  return data satisfies TimezoneLoaderData & DurationBasisLoaderData
}

export default function OrgLayout({
  loaderData: {
    user,
    organization,
    membership,
    organizations,
    defaultOpen,
    teams,
    selectedTeamId,
    isAdmin,
  },
}: Route.ComponentProps) {
  const { Breadcrumbs } = useBreadcrumbs()
  const matches = useMatches()
  const mergedHandle = matches.reduce<Record<string, unknown>>((acc, m) => {
    if (m.handle && typeof m.handle === 'object') Object.assign(acc, m.handle)
    return acc
  }, {}) as RouteHandle

  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetTitle, setSheetTitle] = useState<string | null>(null)
  const openSheetImpl = useCallback((title: string) => {
    setSheetTitle(title)
    setSheetOpen(true)
  }, [])
  const openSheet = isAdmin ? openSheetImpl : null

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <SkipLink />
      <AppSidebar
        user={user}
        organization={organization}
        organizations={organizations}
        memberRole={membership.role}
        teams={teams}
        selectedTeamId={selectedTeamId}
      />
      <div
        id="content"
        className={cn(
          'ml-auto w-full max-w-full',
          'peer-data-[state=collapsed]:w-[calc(100%-var(--sidebar-width-icon)-1rem)]',
          'peer-data-[state=expanded]:w-[calc(100%-var(--sidebar-width))]',
          'transition-[width] duration-200 ease-linear',
          'flex h-svh flex-col',
        )}
      >
        <Header fixed={mergedHandle.headerFixed}>
          <Breadcrumbs />
        </Header>
        <Main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="outline-hidden"
          fixed={mergedHandle.mainFixed}
        >
          <PRHideByTitleFilterContext.Provider value={openSheet}>
            <Outlet />
            {isAdmin && (
              <PrTitleFilterSheet
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                pullRequestTitle={sheetTitle}
              />
            )}
          </PRHideByTitleFilterContext.Provider>
        </Main>
      </div>
    </SidebarProvider>
  )
}
