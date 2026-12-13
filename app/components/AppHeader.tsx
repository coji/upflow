import { href, Link } from 'react-router'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  HStack,
  Spacer,
} from '~/app/components/ui'
import { authClient } from '~/app/libs/auth-client'
import { DropdownMenuLogout } from '~/app/routes/_auth/logout'
import { OrganizationSwitcher } from '~/app/routes/resources/organization'
import { m } from '~/app/paraglide/messages'

interface AppHeaderProps {
  isAdmin?: boolean
}

export const AppHeader = ({ isAdmin = false }: AppHeaderProps) => {
  const { data: session } = authClient.useSession()
  const user = session?.user

  return (
    <header className="flex items-center gap-2 px-4 py-1">
      <HStack className="min-w-0">
        {/* The wordmark is not a heading: each page brings its own h1 */}
        <div className="text-2xl font-bold">
          <Link
            to={isAdmin ? href('/admin') : href('/')}
            className="whitespace-nowrap"
          >
            Upflow{' '}
            {isAdmin && (
              <span className="text-destructive">{m.header_admin()}</span>
            )}
          </Link>
        </div>

        {session && <OrganizationSwitcher />}
      </HStack>

      <Spacer />

      {user && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full">
              <Avatar>
                <AvatarImage src={user.image ?? undefined} alt={user.name} />
                <AvatarFallback>{user.name}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>
              <HStack>
                <div>
                  <p className="text-sm">{user.name}</p>
                  <p className="text-muted-foreground text-xs">{user.email}</p>
                </div>
                <Spacer />
                <Badge
                  variant={user.role === 'admin' ? 'destructive' : 'default'}
                >
                  {user.role}
                </Badge>
              </HStack>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              {isAdmin ? (
                <Link to={href('/')}>{m.header_user_view()}</Link>
              ) : (
                <Link to={href('/admin')}>{m.header_admin()}</Link>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <DropdownMenuLogout />
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </header>
  )
}
