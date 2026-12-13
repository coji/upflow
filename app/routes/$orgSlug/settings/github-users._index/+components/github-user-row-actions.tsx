import type { Row } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import {
  LogInIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  TrashIcon,
} from 'lucide-react'
import { useFetcher } from 'react-router'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { Button } from '~/app/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/app/components/ui/dropdown-menu'
import type { GithubUserRow } from '../queries.server'
import { m } from '~/app/paraglide/messages'

export function GithubUserRowActions({
  row,
  isSelf,
}: {
  row: Row<AppTableFeatures, GithubUserRow>
  isSelf: boolean
}) {
  const user = row.original
  const deleteFetcher = useFetcher()
  const toggleFetcher = useFetcher()

  const handleAllowLogin = () => {
    const formData = new FormData()
    formData.set('intent', 'toggle-active')
    formData.set('login', user.login)
    formData.set('isActive', '1')
    toggleFetcher.submit(formData, { method: 'post' })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">
              {m.row_actions_label({ name: user.login })}
            </span>
            <MoreHorizontalIcon className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{m.common_actions()}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {user.isActive ? (
            <DropdownMenuItem
              onClick={() => {
                toggleFetcher.submit(
                  {
                    intent: 'confirm-toggle-active',
                    login: user.login,
                    isActive: '0',
                  },
                  { method: 'post' },
                )
              }}
              disabled={isSelf}
            >
              <LogOutIcon className="mr-2 h-4 w-4" />
              {m.gh_users_revoke_login()} {isSelf && m.members_you()}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={handleAllowLogin}>
              <LogInIcon className="mr-2 h-4 w-4" />
              {m.gh_users_allow_login()}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              deleteFetcher.submit(
                { intent: 'confirm-delete', login: user.login },
                { method: 'post' },
              )
            }}
            className="text-destructive"
            disabled={isSelf}
          >
            <TrashIcon className="mr-2 h-4 w-4" />
            {m.common_delete()} {isSelf && m.members_you()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        title={m.gh_users_revoke_login()}
        desc={m.gh_users_revoke_confirm({ login: user.login })}
        confirmText={m.gh_users_revoke()}
        destructive
        fetcher={toggleFetcher}
      >
        <input type="hidden" name="intent" value="toggle-active" />
        <input type="hidden" name="login" value={user.login} />
        <input type="hidden" name="isActive" value="0" />
      </ConfirmDialog>

      <ConfirmDialog
        title={m.gh_users_delete_title()}
        desc={m.gh_users_delete_confirm({ login: user.login })}
        confirmText={m.common_delete()}
        destructive
        fetcher={deleteFetcher}
      >
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="login" value={user.login} />
      </ConfirmDialog>
    </>
  )
}
