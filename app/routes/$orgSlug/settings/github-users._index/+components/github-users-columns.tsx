import type { ColumnDef } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import { ExternalLinkIcon } from 'lucide-react'
import { useState } from 'react'
import { useFetcher } from 'react-router'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { EditableCell } from '~/app/components/editable-cell'
import { ExternalLink } from '~/app/components/external-link'
import { Avatar, AvatarFallback, AvatarImage } from '~/app/components/ui/avatar'
import { Badge } from '~/app/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import dayjs from '~/app/libs/dayjs'
import { hasFetcherError } from '~/app/libs/fetcher-error'
import { teamRoleLabel } from '~/app/libs/team-roles'
import type { GithubUserRow } from '../queries.server'
import { DataTableColumnHeader } from './data-table-column-header'
import { GithubUserRowActions } from './github-user-row-actions'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

const UNSET_VALUE = '__none__' as const
const USER_TYPES = [
  { value: 'User', label: m.gh_user_type_user },
  { value: 'Bot', label: m.gh_user_type_bot },
] as const

function getConfirmDesc(login: string, pendingType: string): string {
  switch (pendingType) {
    case 'Bot':
      return m.gh_users_change_to_bot({ login })
    case 'User':
      return m.gh_users_change_to_user({ login })
    default:
      return m.gh_users_clear_type({ login })
  }
}

function UserTypeSelect({
  login,
  type,
}: {
  login: string
  type: string | null
}) {
  const fetcher = useFetcher()
  const [pendingType, setPendingType] = useState<string>(UNSET_VALUE)

  return (
    <>
      <Select
        value={type ?? UNSET_VALUE}
        onValueChange={(value) => {
          if (value !== (type ?? UNSET_VALUE)) {
            setPendingType(value)
            fetcher.submit(
              {
                intent: 'confirm-update-type',
                login,
                type: value === UNSET_VALUE ? '' : value,
              },
              { method: 'post' },
            )
          }
        }}
        disabled={fetcher.state !== 'idle'}
      >
        <SelectTrigger
          className="h-8 w-24"
          aria-label={m.gh_users_type_label({ login })}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNSET_VALUE} label={m.gh_users_type_not_set()}>
            <span className="text-muted-foreground">
              {m.gh_users_type_not_set()}
            </span>
          </SelectItem>
          {USER_TYPES.map((t) => (
            <SelectItem key={t.value} value={t.value}>
              {t.label()}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <ConfirmDialog
        title={m.gh_users_change_type_title()}
        desc={getConfirmDesc(login, pendingType)}
        confirmText={m.gh_users_change()}
        destructive={pendingType === 'Bot'}
        fetcher={fetcher}
      >
        <input type="hidden" name="intent" value="update-type" />
        <input type="hidden" name="login" value={login} />
        <input
          type="hidden"
          name="type"
          value={pendingType === UNSET_VALUE ? '' : pendingType}
        />
      </ConfirmDialog>
    </>
  )
}

function EditableDisplayName({
  login,
  displayName,
}: {
  login: string
  displayName: string
}) {
  const fetcher = useFetcher()

  return (
    <EditableCell
      value={displayName}
      label={m.gh_users_col_display_name()}
      pending={fetcher.state !== 'idle'}
      error={hasFetcherError(fetcher)}
      onSave={(newValue) => {
        const formData = new FormData()
        formData.set('intent', 'update')
        formData.set('login', login)
        formData.set('displayName', newValue)
        fetcher.submit(formData, { method: 'post' })
      }}
    />
  )
}

export function createColumns(
  timezone: string,
): ColumnDef<AppTableFeatures, GithubUserRow, any>[] {
  return [
    {
      accessorKey: 'login',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.gh_users_col_login()} />
      ),
      cell: ({ row }) => {
        const login = row.getValue<string>('login')
        return (
          <div className="flex items-center gap-2">
            <Avatar className="size-7">
              <AvatarImage
                src={`https://github.com/${login}.png`}
                alt={login}
              />
              <AvatarFallback className="text-xs">
                {login.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <ExternalLink
              href={`https://github.com/${login}`}
              className="inline-flex items-center gap-1 font-medium hover:underline"
            >
              {login}
              <ExternalLinkIcon className="h-3 w-3" />
            </ExternalLink>
          </div>
        )
      },
      enableHiding: false,
    },
    {
      accessorKey: 'displayName',
      meta: { label: m.gh_users_col_display_name() },
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={m.gh_users_col_display_name()}
        />
      ),
      cell: ({ row }) => (
        <EditableDisplayName
          login={row.original.login}
          displayName={row.getValue('displayName')}
        />
      ),
    },
    {
      accessorKey: 'type',
      meta: { label: m.gh_users_col_type() },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.gh_users_col_type()} />
      ),
      cell: ({ row }) => (
        <UserTypeSelect login={row.original.login} type={row.original.type} />
      ),
    },
    {
      accessorKey: 'isActive',
      meta: { label: m.gh_users_col_login_status() },
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={m.gh_users_col_login_status()}
        />
      ),
      cell: ({ row }) => (
        <Badge
          variant={row.original.isActive ? 'secondary' : 'outline'}
          className={
            row.original.isActive ? undefined : 'text-muted-foreground'
          }
        >
          {row.original.isActive ? m.gh_users_allowed() : m.gh_users_denied()}
        </Badge>
      ),
    },
    {
      accessorKey: 'teams',
      meta: { label: m.gh_users_col_teams() },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.gh_users_col_teams()} />
      ),
      cell: ({ row }) =>
        row.original.teams.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {row.original.teams.map(({ teamName, role }) => (
              <Badge key={`${teamName}-${role}`} variant="outline">
                {role === 'member'
                  ? teamName
                  : m.gh_users_team_with_role({
                      team: teamName,
                      role: teamRoleLabel(role),
                    })}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      enableSorting: false,
    },
    {
      accessorKey: 'lastActivityAt',
      meta: { label: m.gh_users_col_last_activity() },
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={m.gh_users_col_last_activity()}
        />
      ),
      cell: ({ row }) => {
        const value = row.getValue<string | null>('lastActivityAt')
        return (
          <div className="text-muted-foreground text-nowrap">
            {value
              ? dayjs.utc(value).tz(timezone).locale(getLocale()).fromNow()
              : '-'}
          </div>
        )
      },
    },
    {
      id: 'actions',
      cell: ({ row, table }) => (
        <GithubUserRowActions
          row={row}
          isSelf={row.original.login === table.options.meta?.currentGithubLogin}
        />
      ),
    },
  ]
}
