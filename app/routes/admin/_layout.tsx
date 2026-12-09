import { Outlet, href } from 'react-router'
import { AppHeader, AppLayout } from '~/app/components'
import { superAdminMiddleware } from '~/app/middleware/super-admin'
import { m } from '~/app/paraglide/messages'

export const meta = () => [{ title: 'Upflow Admin' }]

export const handle = {
  breadcrumb: () => ({ label: m.header_admin(), to: href('/admin') }),
}

export const middleware = [superAdminMiddleware]

const AdminLayoutPage = () => {
  return (
    <AppLayout header={<AppHeader isAdmin />}>
      <Outlet />
    </AppLayout>
  )
}
export default AdminLayoutPage
