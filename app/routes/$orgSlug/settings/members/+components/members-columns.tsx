import type { ColumnDef } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import { Avatar, AvatarFallback, AvatarImage } from '~/app/components/ui/avatar'
import { Badge } from '~/app/components/ui/badge'
import { formatDate } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { getLocale } from '~/app/libs/locale'
import type { MemberRow } from '../queries.server'
import { DataTableColumnHeader } from './data-table-column-header'
import { MemberRowActions } from './member-row-actions'
import { m } from '~/app/paraglide/messages'

const ROLE_LABELS: Record<string, () => string> = {
  owner: m.role_owner,
  admin: m.role_admin,
  member: m.role_member,
}

export function createColumns(
  timezone: string,
): ColumnDef<AppTableFeatures, MemberRow, any>[] {
  return [
    {
      accessorKey: 'name',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.members_col_name()} />
      ),
      cell: ({ row }) => {
        const name = row.getValue<string>('name')
        const image = row.original.image
        return (
          <div className="flex items-center gap-2">
            <Avatar className="size-7">
              <AvatarImage src={image ?? undefined} alt={name} />
              <AvatarFallback className="text-xs">
                {name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')}
              </AvatarFallback>
            </Avatar>
            <span className="font-medium">{name}</span>
          </div>
        )
      },
      enableHiding: false,
    },
    {
      accessorKey: 'email',
      meta: { label: m.members_col_email() },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.members_col_email()} />
      ),
      cell: ({ row }) => (
        <div className="text-nowrap">{row.getValue('email')}</div>
      ),
    },
    {
      accessorKey: 'role',
      meta: { label: m.members_role() },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.members_role()} />
      ),
      cell: ({ row }) => {
        const role = row.getValue<string>('role')
        return (
          <Badge variant={role === 'owner' ? 'default' : 'secondary'}>
            {ROLE_LABELS[role]?.() ?? role}
          </Badge>
        )
      },
      enableSorting: false,
    },
    {
      accessorKey: 'createdAt',
      meta: { label: m.members_col_joined() },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={m.members_col_joined()} />
      ),
      cell: ({ row }) => (
        <div className="text-muted-foreground text-nowrap">
          {formatDate(
            dayjs.utc(row.getValue('createdAt')).tz(timezone),
            'fullDate',
            getLocale(),
          )}
        </div>
      ),
    },
    {
      id: 'actions',
      cell: ({ row, table }) => (
        <MemberRowActions
          row={row}
          currentMembershipId={table.options.meta?.currentMembershipId}
          currentMemberRole={table.options.meta?.currentMemberRole}
        />
      ),
    },
  ]
}
