import {
  AlertTriangleIcon,
  AtSignIcon,
  DatabaseIcon,
  FileSpreadsheetIcon,
  FilterIcon,
  GitPullRequestIcon,
  GroupIcon,
  PlugIcon,
  SettingsIcon,
  TagsIcon,
  UsersIcon,
} from 'lucide-react'
import { Outlet, href } from 'react-router'
import { orgAdminMiddleware } from '~/app/middleware/org-admin'
import type { RouteHandle } from '~/app/routes/$orgSlug/_layout'
import SidebarNav from './+components/sidebar-nav'
import type { Route } from './+types/_layout'
import { m } from '~/app/paraglide/messages'

export const handle: RouteHandle = {
  breadcrumb: (_data: unknown, params?: Record<string, string>) => ({
    label: m.settings_title(),
    to: href('/:orgSlug/settings', { orgSlug: params?.orgSlug ?? '' }),
  }),
}

export const middleware = [orgAdminMiddleware]

export const loader = ({ params }: Route.LoaderArgs) => {
  return { orgSlug: params.orgSlug }
}

export default function SettingsLayout({
  loaderData: { orgSlug },
}: Route.ComponentProps) {
  const sidebarNavItems = [
    {
      title: m.settings_nav_general(),
      icon: <SettingsIcon size={16} />,
      href: href('/:orgSlug/settings', { orgSlug }),
    },
    {
      title: m.settings_nav_integration(),
      icon: <PlugIcon size={16} />,
      href: href('/:orgSlug/settings/integration', { orgSlug }),
    },
    {
      title: m.settings_nav_members(),
      icon: <UsersIcon size={16} />,
      href: href('/:orgSlug/settings/members', { orgSlug }),
    },
    {
      title: m.settings_nav_repositories(),
      icon: <GitPullRequestIcon size={16} />,
      href: href('/:orgSlug/settings/repositories', { orgSlug }),
    },
    {
      title: m.settings_nav_teams(),
      icon: <GroupIcon size={16} />,
      href: href('/:orgSlug/settings/teams', { orgSlug }),
    },
    {
      title: m.settings_nav_github_users(),
      icon: <AtSignIcon size={16} />,
      href: href('/:orgSlug/settings/github-users', { orgSlug }),
    },
    {
      title: m.settings_nav_pr_filters(),
      icon: <FilterIcon size={16} />,
      href: href('/:orgSlug/settings/pr-filters', { orgSlug }),
    },
    {
      title: m.settings_nav_pr_types(),
      icon: <TagsIcon size={16} />,
      href: href('/:orgSlug/settings/pr-types', { orgSlug }),
    },
    {
      title: m.settings_nav_export(),
      icon: <FileSpreadsheetIcon size={16} />,
      href: href('/:orgSlug/settings/export', { orgSlug }),
    },
    {
      title: m.settings_nav_data_management(),
      icon: <DatabaseIcon size={16} />,
      href: href('/:orgSlug/settings/data-management', { orgSlug }),
    },
    {
      title: m.settings_nav_danger_zone(),
      icon: <AlertTriangleIcon size={16} />,
      href: href('/:orgSlug/settings/danger', { orgSlug }),
    },
  ]

  // Each page shows its own title as the h1, so the layout has no header
  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:gap-12">
      <aside className="lg:sticky lg:top-4 lg:w-52 lg:shrink-0 lg:self-start">
        <SidebarNav items={sidebarNavItems} />
      </aside>
      <div className="flex min-w-0 flex-1 pb-8">
        <Outlet />
      </div>
    </div>
  )
}
