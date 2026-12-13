import { requireUser } from '~/app/services/auth.server'
import type { OrganizationSwitcherData } from '~/app/components/organization-switcher'
import { listUserOrganizations } from '~/app/routes/resources/+organization/functions/queries.server'
import type { Route } from './+types/organization'

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { user } = await requireUser(request)
  const organizations = await listUserOrganizations(user.id)

  return { organizations } satisfies OrganizationSwitcherData
}
