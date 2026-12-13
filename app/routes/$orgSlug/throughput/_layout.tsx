import { Outlet } from 'react-router'
import type { RouteHandle } from '~/app/routes/$orgSlug/_layout'

export const handle: RouteHandle = {
  // A group name, not a page: no link, so it never lands on an arbitrary sibling page
  breadcrumb: () => ({
    label: 'Throughput',
  }),
}

export default function ThroughputLayout() {
  return <Outlet />
}
