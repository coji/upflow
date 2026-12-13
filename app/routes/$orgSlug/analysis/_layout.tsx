import { Outlet } from 'react-router'
import type { RouteHandle } from '~/app/routes/$orgSlug/_layout'

export const handle: RouteHandle = {
  breadcrumb: () => ({
    label: 'Analysis',
  }),
}

export default function AnalysisLayout() {
  return <Outlet />
}
