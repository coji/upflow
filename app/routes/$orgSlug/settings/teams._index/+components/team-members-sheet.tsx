import {
  CheckIcon,
  ChevronsUpDownIcon,
  PlusIcon,
  TrashIcon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useFetcher } from 'react-router'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  HStack,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
} from '~/app/components/ui'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '~/app/components/ui/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { useTimezone } from '~/app/hooks/use-timezone'
import dayjs from '~/app/libs/dayjs'
import { extractFormError } from '~/app/libs/form-error'
import { TEAM_ROLES, type TeamRole, teamRoleLabel } from '~/app/libs/team-roles'
import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'
import type { CurrentTeamMembership, MemberCandidate } from '../queries.server'

const todayIn = (timezone: string) => dayjs().tz(timezone).format('YYYY-MM-DD')

/** Substring match on the login (item value) or the display name (keyword) */
const matchesUser = (value: string, search: string, keywords?: string[]) => {
  const query = search.trim().toLowerCase()
  return [value, ...(keywords ?? [])].some((text) =>
    text.toLowerCase().includes(query),
  )
    ? 1
    : 0
}

function RoleSelect({
  id,
  name,
  value,
  onValueChange,
  disabled,
  ariaLabel,
}: {
  id?: string
  name?: string
  value: TeamRole
  onValueChange: (role: TeamRole) => void
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <Select
      name={name}
      value={value}
      onValueChange={(v) => onValueChange(v as TeamRole)}
      disabled={disabled}
    >
      <SelectTrigger id={id} size="sm" className="w-36" aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TEAM_ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {teamRoleLabel(role)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function UserPicker({
  id,
  candidates,
  memberLogins,
  value,
  onChange,
}: {
  id: string
  candidates: MemberCandidate[]
  memberLogins: Set<string>
  value: string
  onChange: (login: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = candidates.find((c) => c.login === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span
            className={cn('truncate', !selected && 'text-muted-foreground')}
          >
            {selected
              ? selected.displayName
              : m.teams_members_user_placeholder()}
          </span>
          <ChevronsUpDownIcon className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) p-0"
        align="start"
      >
        <Command filter={matchesUser}>
          <CommandInput placeholder={m.teams_members_search_placeholder()} />
          <CommandList>
            <CommandEmpty>{m.teams_members_no_results()}</CommandEmpty>
            <CommandGroup>
              {candidates.map((c) => {
                const inTeam = memberLogins.has(c.login.toLowerCase())
                return (
                  <CommandItem
                    key={c.login}
                    value={c.login}
                    keywords={[c.displayName]}
                    disabled={inTeam}
                    onSelect={() => {
                      onChange(c.login)
                      setOpen(false)
                    }}
                  >
                    <CheckIcon
                      className={cn(
                        c.login === value ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <span className="truncate">{c.displayName}</span>
                    <span className="text-muted-foreground truncate text-xs">
                      {c.login}
                    </span>
                    {inTeam && (
                      <span className="text-muted-foreground ml-auto text-xs">
                        {m.teams_members_in_team()}
                      </span>
                    )}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function AddMemberForm({
  teamId,
  candidates,
  memberLogins,
}: {
  teamId: string
  candidates: MemberCandidate[]
  memberLogins: Set<string>
}) {
  const fetcher = useFetcher<{
    ok?: boolean
    lastResult?: { error?: Record<string, string[] | undefined> | null } | null
  }>()
  const timezone = useTimezone()
  const today = todayIn(timezone)
  const [login, setLogin] = useState('')
  const [role, setRole] = useState<TeamRole>('member')
  const ids = { user: useId(), role: useId(), start: useId() }
  const formError = extractFormError(fetcher.data)

  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.ok) {
      setLogin('')
      setRole('member')
    }
  }, [fetcher.state, fetcher.data])

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="add-member" />
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="login" value={login} />
      <Stack>
        <div className="space-y-1">
          <Label htmlFor={ids.user}>{m.teams_members_user()}</Label>
          <UserPicker
            id={ids.user}
            candidates={candidates}
            memberLogins={memberLogins}
            value={login}
            onChange={setLogin}
          />
        </div>
        <HStack className="items-end gap-2">
          {/* grid, not space-y: the Select's hidden native select would take a margin */}
          <div className="grid gap-1">
            <Label htmlFor={ids.role}>{m.teams_members_col_role()}</Label>
            <RoleSelect
              id={ids.role}
              name="role"
              value={role}
              onValueChange={setRole}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={ids.start}>{m.teams_members_start_date()}</Label>
            <Input
              id={ids.start}
              type="date"
              name="startDate"
              defaultValue={today}
              max={today}
              required
              className="h-8 w-40"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            loading={fetcher.state !== 'idle'}
            disabled={!login}
          >
            <PlusIcon size={16} />
            {m.common_add()}
          </Button>
        </HStack>
        {formError && <p className="text-destructive text-sm">{formError}</p>}
      </Stack>
    </fetcher.Form>
  )
}

function MemberRow({
  member,
  teamName,
}: {
  member: CurrentTeamMembership
  teamName: string
}) {
  const roleFetcher = useFetcher()
  const endFetcher = useFetcher()
  const timezone = useTimezone()
  const endDateId = useId()
  const formatDate = (value: string | null) =>
    value ? dayjs.utc(value).tz(timezone).format('YYYY-MM-DD') : '-'
  const roleChangedLater =
    member.effectiveFrom !== null && member.effectiveFrom !== member.memberSince

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{member.displayName}</div>
        <div className="text-muted-foreground text-xs">{member.login}</div>
      </TableCell>
      <TableCell>
        <RoleSelect
          value={member.role}
          ariaLabel={m.teams_members_role_of({ name: member.displayName })}
          disabled={roleFetcher.state !== 'idle'}
          onValueChange={(role) =>
            roleFetcher.submit(
              { intent: 'change-member-role', membershipId: member.id, role },
              { method: 'post' },
            )
          }
        />
      </TableCell>
      <TableCell className="text-nowrap">
        <div>{formatDate(member.memberSince)}</div>
        {roleChangedLater && (
          <div className="text-muted-foreground text-xs">
            {m.teams_members_role_since({
              role: teamRoleLabel(member.role),
              date: formatDate(member.effectiveFrom),
            })}
          </div>
        )}
        {member.effectiveTo && (
          <div className="text-muted-foreground text-xs">
            {m.teams_members_leaves_on({
              date: formatDate(member.effectiveTo),
            })}
          </div>
        )}
      </TableCell>
      <TableCell>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={m.teams_members_remove_label({
            name: member.displayName,
          })}
          onClick={() =>
            endFetcher.submit(
              { intent: 'confirm-end-membership', membershipId: member.id },
              { method: 'post' },
            )
          }
        >
          <TrashIcon size={14} />
        </Button>
        <ConfirmDialog
          title={m.teams_members_remove_title()}
          desc={m.teams_members_remove_confirm({
            name: member.displayName,
            team: teamName,
          })}
          confirmText={m.teams_members_remove()}
          destructive
          fetcher={endFetcher}
          fields={(formId) => (
            <div className="space-y-1">
              <Label htmlFor={endDateId}>{m.teams_members_end_date()}</Label>
              <Input
                id={endDateId}
                form={formId}
                type="date"
                name="endDate"
                defaultValue={todayIn(timezone)}
                min={
                  member.memberSince
                    ? formatDate(member.memberSince)
                    : undefined
                }
                required
                className="w-40"
              />
              <p className="text-muted-foreground text-xs">
                {m.teams_members_end_date_help()}
              </p>
            </div>
          )}
        >
          <input type="hidden" name="intent" value="end-membership" />
          <input type="hidden" name="membershipId" value={member.id} />
        </ConfirmDialog>
      </TableCell>
    </TableRow>
  )
}

export function TeamMembersSheet({
  team,
  members,
  candidates,
  open,
  onOpenChange,
}: {
  team: { id: string; name: string }
  members: CurrentTeamMembership[]
  candidates: MemberCandidate[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const memberLogins = new Set(members.map((mb) => mb.login.toLowerCase()))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{m.teams_members_title({ name: team.name })}</SheetTitle>
          <SheetDescription>{m.teams_members_description()}</SheetDescription>
        </SheetHeader>
        <Stack gap="6" className="overflow-y-auto px-4 pb-4">
          <AddMemberForm
            teamId={team.id}
            candidates={candidates}
            memberLogins={memberLogins}
          />
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{m.teams_members_col_name()}</TableHead>
                  <TableHead>{m.teams_members_col_role()}</TableHead>
                  <TableHead>{m.teams_members_start_date()}</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.length > 0 ? (
                  members.map((member) => (
                    <MemberRow
                      key={member.id}
                      member={member}
                      teamName={team.name}
                    />
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="text-muted-foreground h-24 text-center"
                    >
                      {m.teams_members_none()}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Stack>
      </SheetContent>
    </Sheet>
  )
}
