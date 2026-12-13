import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import type { Row } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import { MoreHorizontalIcon, TrashIcon, UserCogIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useFetcher } from 'react-router'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { Button } from '~/app/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/app/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuGroupLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/app/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import { isOrgOwner, type MemberRole } from '~/app/libs/member-role'
import type { action } from '../index'
import { changeRoleSchema } from '../+schema'
import type { MemberRow } from '../queries.server'
import { m } from '~/app/paraglide/messages'

export function MemberRowActions({
  row,
  currentMembershipId,
  currentMemberRole,
}: {
  row: Row<AppTableFeatures, MemberRow>
  currentMembershipId?: string
  currentMemberRole?: MemberRole
}) {
  const member = row.original
  const isSelf = member.id === currentMembershipId
  const isOwner = currentMemberRole ? isOrgOwner(currentMemberRole) : false
  const canManage = !isSelf && (member.role !== 'owner' || isOwner)
  const [roleOpen, setRoleOpen] = useState(false)
  const deleteFetcher = useFetcher()

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" className="h-8 w-8 p-0" />}
          aria-label={m.row_actions_label({ name: member.name })}
        >
          <MoreHorizontalIcon className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuGroupLabel>
              {m.common_actions()}
            </DropdownMenuGroupLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => setRoleOpen(true)}
              disabled={!canManage}
            >
              <UserCogIcon className="mr-2 h-4 w-4" />
              {m.members_change_role()} {isSelf && m.members_you()}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                deleteFetcher.submit(
                  { intent: 'confirm-removeMember', memberId: member.id },
                  { method: 'post' },
                )
              }}
              destructive
              disabled={!canManage}
            >
              <TrashIcon className="mr-2 h-4 w-4" />
              {m.common_remove()} {isSelf && m.members_you()}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        title={m.members_remove_title()}
        desc={
          <div className="space-y-2">
            <p>{m.members_remove_confirm({ name: member.name })}</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>{m.members_remove_item_access()}</li>
              <li>{m.members_remove_item_data()}</li>
              <li>{m.members_remove_item_rejoin()}</li>
            </ul>
          </div>
        }
        confirmText={m.common_remove()}
        destructive
        fetcher={deleteFetcher}
      >
        <input type="hidden" name="intent" value="removeMember" />
        <input type="hidden" name="memberId" value={member.id} />
      </ConfirmDialog>

      {roleOpen && (
        <ChangeRoleDialog
          open={roleOpen}
          onOpenChange={setRoleOpen}
          member={member}
          canGrantOwner={isOwner}
        />
      )}
    </>
  )
}

function ChangeRoleDialog({
  open,
  onOpenChange,
  member,
  canGrantOwner,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  member: MemberRow
  canGrantOwner: boolean
}) {
  const fetcher = useFetcher<typeof action>()
  const isSubmitting = fetcher.state !== 'idle'

  const [form, fields] = useForm({
    lastResult: fetcher.data?.lastResult ?? undefined,
    defaultValue: {
      intent: 'changeRole',
      memberId: member.id,
      role: member.role,
    },
    onValidate: ({ formData }) =>
      parseWithZod(formData, { schema: changeRoleSchema }),
  })

  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.ok === true) {
      onOpenChange(false)
    }
  }, [fetcher.state, fetcher.data, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <fetcher.Form
          method="POST"
          {...getFormProps(form)}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle>{m.members_change_role()}</DialogTitle>
            <DialogDescription>
              {m.members_change_role_description({ name: member.name })}
            </DialogDescription>
          </DialogHeader>
          {form.errors && form.errors.length > 0 && (
            <p className="text-destructive text-sm">{form.errors.join(', ')}</p>
          )}
          <input
            {...getInputProps(fields.intent, { type: 'hidden' })}
            key={fields.intent.key}
          />
          <input
            {...getInputProps(fields.memberId, { type: 'hidden' })}
            key={fields.memberId.key}
          />
          <Select
            key={fields.role.key}
            name={fields.role.name}
            defaultValue={fields.role.initialValue}
          >
            <SelectTrigger className="w-full" aria-label={m.members_role()}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {canGrantOwner && (
                <SelectItem value="owner">{m.role_owner()}</SelectItem>
              )}
              <SelectItem value="admin">{m.role_admin()}</SelectItem>
              <SelectItem value="member">{m.role_member()}</SelectItem>
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              {m.common_cancel()}
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {m.common_save()}
            </Button>
          </DialogFooter>
        </fetcher.Form>
      </DialogContent>
    </Dialog>
  )
}
