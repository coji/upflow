import { PlusIcon } from 'lucide-react'
import { Link, href } from 'react-router'
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui'
import type { Route } from './+types/index'
import { listOrganizations } from './queries.server'
import { m } from '~/app/paraglide/messages'

export const loader = async () => ({
  organizations: await listOrganizations(),
})

const AdminOrganizationIndex = ({
  loaderData: { organizations },
}: Route.ComponentProps) => {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>{m.admin_organizations()}</PageHeaderTitle>
        </PageHeaderHeading>
        <PageHeaderActions>
          <Button asChild variant="outline">
            <Link to={href('/admin/create')}>
              <PlusIcon />
              {m.admin_create_org()}
            </Link>
          </Button>
        </PageHeaderActions>
      </PageHeader>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{m.admin_col_name()}</TableHead>
              <TableHead>{m.admin_col_slug()}</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">{m.admin_col_action()}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {organizations.map((organization) => (
              <TableRow key={organization.id}>
                <TableCell className="font-medium">
                  <Link
                    to={href('/:orgSlug', { orgSlug: organization.slug })}
                    className="hover:underline"
                  >
                    {organization.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {organization.slug}
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="ghost">
                    <Link
                      to={href('/:orgSlug/settings', {
                        orgSlug: organization.slug,
                      })}
                    >
                      {m.settings_title()}
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
export default AdminOrganizationIndex
