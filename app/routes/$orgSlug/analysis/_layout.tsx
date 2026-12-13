import { Outlet } from 'react-router'
import type { RouteHandle } from '~/app/routes/$orgSlug/_layout'
import { m } from '~/app/paraglide/messages'

export const handle: RouteHandle = {
  breadcrumb: () => ({
    label: m.nav_group_analysis(),
  }),
}

export default function AnalysisLayout() {
  return <Outlet />
}
