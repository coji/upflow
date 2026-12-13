import { PlusCircleIcon } from 'lucide-react'
import { Link, href } from 'react-router'
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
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
    <Card>
      <CardHeader>
        <CardTitle as="h1">{m.admin_organizations()}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border shadow-xs">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{m.admin_col_name()}</TableHead>
                <TableHead>{m.admin_col_slug()}</TableHead>
                <TableHead>{m.admin_col_action()}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {organizations.map((organization) => (
                <TableRow key={organization.id}>
                  <TableCell>{organization.name}</TableCell>
                  <TableCell>{organization.slug}</TableCell>
                  <TableCell>
                    <Button asChild size="sm" variant="link">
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
      </CardContent>
      <CardFooter>
        <Button asChild className="w-full" variant="outline">
          <Link to={href('/admin/create')}>
            <PlusCircleIcon />
            {m.admin_create_new()}
          </Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
export default AdminOrganizationIndex
