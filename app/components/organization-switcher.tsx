import { ChevronsUpDownIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { href, Link, useFetcher } from 'react-router'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/app/components/ui'
import { useCurrentOrganization } from '~/app/hooks/use-current-organization'
import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'

/** What the /resources/organization loader returns for the switcher. */
export interface OrganizationSwitcherData {
  organizations: { id: string; name: string; slug: string }[]
}

interface OrganizationSwitcherProps extends React.ComponentPropsWithoutRef<
  typeof DropdownMenuTrigger
> {}
export const OrganizationSwitcher = ({
  className,
}: OrganizationSwitcherProps) => {
  const fetcher = useFetcher<OrganizationSwitcherData>()
  const { load } = fetcher
  const [open, setOpen] = useState(false)

  useEffect(() => {
    load(href('/resources/organization'))
  }, [load])

  const currentOrgSlug = useCurrentOrganization()

  const currentOrganization = fetcher.data?.organizations.find(
    (org) => org.slug === currentOrgSlug,
  )

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            aria-expanded={open}
            aria-label={m.org_switcher_select()}
            className={cn('w-40 min-w-0 justify-between md:w-48', className)}
          />
        }
      >
        <span className="min-w-0 truncate">
          {currentOrganization
            ? currentOrganization.name
            : m.org_switcher_select()}
        </span>
        <ChevronsUpDownIcon className="ml-auto h-4 w-4 shrink-0 opacity-50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-40 p-0 md:w-48">
        {fetcher.data?.organizations.map((organization) => (
          <DropdownMenuGroup key={organization.id}>
            <DropdownMenuItem
              render={
                <Link to={href('/:orgSlug', { orgSlug: organization.slug })} />
              }
            >
              {organization.name}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
