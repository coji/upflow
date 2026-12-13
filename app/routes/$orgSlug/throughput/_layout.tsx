import { Outlet } from 'react-router'
import type { RouteHandle } from '~/app/routes/$orgSlug/_layout'

export const handle: RouteHandle = {
  breadcrumb: () => ({
    label: 'Throughput',
  }),
}

export default function ThroughputLayout() {
  return <Outlet />
}
