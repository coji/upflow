import { Outlet, href } from 'react-router'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_repositories(),
    to: href('/:orgSlug/settings/repositories', { orgSlug: params.orgSlug }),
  }),
}

export default function RepositoriesLayout() {
  return <Outlet />
}
