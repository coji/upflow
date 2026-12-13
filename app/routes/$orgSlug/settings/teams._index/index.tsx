import { parseWithZod } from '@conform-to/zod/v4'
import { PlusIcon, TrashIcon, UsersIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { data, href, useFetcher } from 'react-router'
import { dataWithError, dataWithSuccess } from 'remix-toast'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { EditableCell } from '~/app/components/editable-cell'
import { Button, HStack, Input, Stack } from '~/app/components/ui'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import {
  isCalendarDate,
  startOfDateInTimezone,
  storedUtcNow,
} from '~/app/libs/date-utils'
import { getErrorMessage, toErrorReply } from '~/app/libs/error-message'
import { hasFetcherError } from '~/app/libs/fetcher-error'
import dayjs from '~/app/libs/dayjs'
import { TEAM_ROLES, teamRoleLabel } from '~/app/libs/team-roles'
import { orgContext, timezoneContext } from '~/app/middleware/context'
import ContentSection from '../+components/content-section'
import type { Route } from './+types/index'
import { TeamMembersSheet } from './+components/team-members-sheet'
import {
  addTeam,
  addTeamMembership,
  changeTeamMembershipRole,
  deleteTeam,
  endTeamMembership,
  updateTeam,
} from './mutations.server'
import {
  type CurrentTeamMembership,
  listCurrentTeamMemberships,
  listMemberCandidates,
  type MemberCandidate,
} from './queries.server'
import { listTeams } from '~/app/services/team-queries.server'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_teams(),
    to: href('/:orgSlug/settings/teams', { orgSlug: params.orgSlug }),
  }),
}

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const [teams, memberships, candidates] = await Promise.all([
    listTeams(organization.id),
    listCurrentTeamMemberships(organization.id, storedUtcNow()),
    listMemberCandidates(organization.id),
  ])
  return { teams, memberships, candidates }
}

const addTeamSchema = z.object({
  intent: z.literal('add'),
  name: z.string().min(1),
  displayOrder: z.coerce.number().int().default(0),
})

const updateTeamSchema = z.object({
  intent: z.literal('update'),
  id: z.string().min(1),
  name: z.string().min(1),
  displayOrder: z.coerce.number().int().default(0),
  personalLimit: z.coerce.number().int().min(1).default(2),
})

const confirmDeleteTeamSchema = z.object({
  intent: z.literal('confirm-delete'),
  id: z.string().min(1),
})

const deleteTeamSchema = z.object({
  intent: z.literal('delete'),
  id: z.string().min(1),
})

const calendarDate = z.string().refine(isCalendarDate, {
  error: () => m.teams_members_error_invalid_date(),
})

const addMemberSchema = z.object({
  intent: z.literal('add-member'),
  teamId: z.string().min(1),
  login: z
    .string()
    .min(1, { error: () => m.teams_members_error_user_not_found() }),
  role: z.enum(TEAM_ROLES),
  startDate: calendarDate,
})

const changeMemberRoleSchema = z.object({
  intent: z.literal('change-member-role'),
  membershipId: z.string().min(1),
  role: z.enum(TEAM_ROLES),
})

const confirmEndMembershipSchema = z.object({
  intent: z.literal('confirm-end-membership'),
  membershipId: z.string().min(1),
})

const endMembershipSchema = z.object({
  intent: z.literal('end-membership'),
  membershipId: z.string().min(1),
  endDate: calendarDate,
})

const actionSchema = z.discriminatedUnion('intent', [
  addTeamSchema,
  updateTeamSchema,
  confirmDeleteTeamSchema,
  deleteTeamSchema,
  addMemberSchema,
  changeMemberRoleSchema,
  confirmEndMembershipSchema,
  endMembershipSchema,
])

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization } = context.get(orgContext)
  const timezone = context.get(timezoneContext)
  const formData = await request.formData()
  const submission = parseWithZod(formData, { schema: actionSchema })
  if (submission.status !== 'success') {
    return data({ ok: false, lastResult: submission.reply() }, { status: 400 })
  }

  return match(submission.value)
    .with({ intent: 'add' }, async ({ name, displayOrder }) => {
      try {
        await addTeam({ name, displayOrder, organizationId: organization.id })
      } catch (e) {
        console.error('Failed to add team:', e)
        return data(
          { ok: false, lastResult: submission.reply(toErrorReply(e)) },
          { status: 400 },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.teams_added() },
      )
    })
    .with(
      { intent: 'update' },
      async ({ id, name, displayOrder, personalLimit }) => {
        try {
          await updateTeam({
            id,
            name,
            displayOrder,
            personalLimit,
            organizationId: organization.id,
          })
        } catch (e) {
          console.error('Failed to update team:', e)
          // The name is edited in place in the table, so the toast carries the reason
          return dataWithError(
            { ok: false, lastResult: submission.reply(toErrorReply(e)) },
            { message: getErrorMessage(e) },
          )
        }
        return dataWithSuccess(
          { ok: true, lastResult: null },
          { message: m.teams_updated() },
        )
      },
    )
    .with({ intent: 'confirm-delete' }, () => {
      return data({ ok: false, lastResult: null, shouldConfirm: true })
    })
    .with({ intent: 'delete' }, async ({ id }) => {
      try {
        await deleteTeam(organization.id, id)
      } catch (e) {
        console.error('Failed to delete team:', e)
        return data(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [getErrorMessage(e)] }),
            shouldConfirm: true,
          },
          { status: 400 },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.teams_deleted() },
      )
    })
    .with(
      { intent: 'add-member' },
      async ({ teamId, login, role, startDate }) => {
        let added: { displayName: string }
        try {
          added = await addTeamMembership({
            organizationId: organization.id,
            teamId,
            login,
            role,
            effectiveFrom: startOfDateInTimezone(startDate, timezone),
            now: storedUtcNow(),
          })
        } catch (e) {
          console.error('Failed to add team member:', e)
          return data(
            {
              ok: false,
              lastResult: submission.reply({
                formErrors: [getErrorMessage(e)],
              }),
            },
            { status: 400 },
          )
        }
        return dataWithSuccess(
          { ok: true, lastResult: null },
          { message: m.teams_members_added({ name: added.displayName }) },
        )
      },
    )
    .with({ intent: 'change-member-role' }, async ({ membershipId, role }) => {
      let changed: Awaited<ReturnType<typeof changeTeamMembershipRole>>
      try {
        changed = await changeTeamMembershipRole({
          organizationId: organization.id,
          membershipId,
          role,
          now: storedUtcNow(),
          correctableFrom: startOfDateInTimezone(
            dayjs().tz(timezone).format('YYYY-MM-DD'),
            timezone,
          ),
        })
      } catch (e) {
        console.error('Failed to change team member role:', e)
        const message = getErrorMessage(e)
        return dataWithError(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [message] }),
          },
          { message },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        {
          message: m.teams_members_role_changed({
            name: changed.displayName,
            from: teamRoleLabel(changed.from),
            to: teamRoleLabel(changed.to),
          }),
        },
      )
    })
    .with({ intent: 'confirm-end-membership' }, () => {
      return data({ ok: false, lastResult: null, shouldConfirm: true })
    })
    .with({ intent: 'end-membership' }, async ({ membershipId, endDate }) => {
      let ended: { displayName: string }
      try {
        ended = await endTeamMembership({
          organizationId: organization.id,
          membershipId,
          effectiveTo: startOfDateInTimezone(endDate, timezone),
          now: storedUtcNow(),
        })
      } catch (e) {
        console.error('Failed to end team membership:', e)
        return data(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [getErrorMessage(e)] }),
            shouldConfirm: true,
          },
          { status: 400 },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.teams_members_removed({ name: ended.displayName }) },
      )
    })
    .exhaustive()
}

function AddTeamForm() {
  const fetcher = useFetcher<typeof action>()
  const [name, setName] = useState('')
  const errorId = useId()
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.ok) setName('')
  }, [fetcher.state, fetcher.data])
  const nameError =
    fetcher.state === 'idle'
      ? fetcher.data?.lastResult?.error?.name?.[0]
      : undefined

  return (
    <fetcher.Form method="post" className="space-y-1">
      <input type="hidden" name="intent" value="add" />
      <input type="hidden" name="displayOrder" value="0" />
      <HStack>
        <Input
          name="name"
          aria-label={m.teams_name_label()}
          placeholder={m.teams_name_placeholder()}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="max-w-xs"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? errorId : undefined}
          required
        />
        <Button
          type="submit"
          size="sm"
          loading={fetcher.state !== 'idle'}
          disabled={!name.trim()}
        >
          <PlusIcon size={16} />
          {m.common_add()}
        </Button>
      </HStack>
      {nameError && (
        <p id={errorId} className="text-destructive text-sm">
          {nameError}
        </p>
      )}
    </fetcher.Form>
  )
}

interface TeamRowProps {
  team: {
    id: string
    name: string
    displayOrder: number
    personalLimit: number
  }
  members: CurrentTeamMembership[]
  candidates: MemberCandidate[]
}

/**
 * The controls of one team (in-place edits, members sheet, delete with
 * confirm). The table row and the phone card lay out the same controls.
 */
function useTeamControls({ team, members, candidates }: TeamRowProps) {
  const updateFetcher = useFetcher()
  const deleteFetcher = useFetcher()
  const [membersOpen, setMembersOpen] = useState(false)
  const updateError = hasFetcherError(updateFetcher)
  const pending = updateFetcher.state !== 'idle'

  const submitUpdate = (
    fields: Partial<{
      name: string
      displayOrder: string
      personalLimit: string
    }>,
  ) => {
    const formData = new FormData()
    formData.set('intent', 'update')
    formData.set('id', team.id)
    formData.set('name', fields.name ?? team.name)
    formData.set(
      'displayOrder',
      fields.displayOrder ?? String(team.displayOrder),
    )
    formData.set(
      'personalLimit',
      fields.personalLimit ?? String(team.personalLimit),
    )
    updateFetcher.submit(formData, { method: 'post' })
  }

  return {
    name: (
      <EditableCell
        value={team.name}
        label={m.teams_col_name()}
        pending={pending}
        error={updateError}
        onSave={(newValue) => submitUpdate({ name: newValue })}
      />
    ),
    order: (
      <EditableCell
        value={String(team.displayOrder)}
        label={m.teams_col_order()}
        pending={pending}
        error={updateError}
        onSave={(newValue) => submitUpdate({ displayOrder: newValue })}
        type="number"
        className="w-20"
      />
    ),
    limit: (
      <EditableCell
        value={String(team.personalLimit)}
        label={m.teams_col_limit()}
        pending={pending}
        error={updateError}
        onSave={(newValue) => submitUpdate({ personalLimit: newValue })}
        type="number"
        className="w-20"
      />
    ),
    members: (
      <>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="text-nowrap"
          onClick={() => setMembersOpen(true)}
        >
          <UsersIcon size={14} />
          {m.teams_members_count({ count: members.length })}
        </Button>
        <TeamMembersSheet
          team={team}
          members={members}
          candidates={candidates}
          open={membersOpen}
          onOpenChange={setMembersOpen}
        />
      </>
    ),
    remove: (
      <>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            deleteFetcher.submit(
              { intent: 'confirm-delete', id: team.id },
              { method: 'post' },
            )
          }}
          aria-label={m.teams_delete_label({ name: team.name })}
        >
          <TrashIcon size={14} aria-hidden />
        </Button>
        <ConfirmDialog
          title={m.teams_delete_title()}
          desc={m.teams_delete_confirm({ name: team.name })}
          confirmText={m.common_delete()}
          destructive
          fetcher={deleteFetcher}
        >
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="id" value={team.id} />
        </ConfirmDialog>
      </>
    ),
  }
}

function TeamRow(props: TeamRowProps) {
  const controls = useTeamControls(props)
  return (
    <TableRow>
      <TableCell>{controls.name}</TableCell>
      <TableCell>{controls.order}</TableCell>
      <TableCell>{controls.limit}</TableCell>
      <TableCell>{controls.members}</TableCell>
      <TableCell>{controls.remove}</TableCell>
    </TableRow>
  )
}

/** Below sm the four columns do not fit, so each team stacks as a card. */
function TeamCard(props: TeamRowProps) {
  const controls = useTeamControls(props)
  return (
    <li className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 font-medium">{controls.name}</div>
        {controls.remove}
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground text-xs">{m.teams_col_order()}</dt>
        <dd>{controls.order}</dd>
        <dt className="text-muted-foreground text-xs">{m.teams_col_limit()}</dt>
        <dd>{controls.limit}</dd>
        <dt className="text-muted-foreground text-xs">
          {m.teams_col_members()}
        </dt>
        <dd>{controls.members}</dd>
      </dl>
    </li>
  )
}

export default function TeamsPage({
  loaderData: { teams, memberships, candidates },
}: Route.ComponentProps) {
  return (
    <ContentSection
      title={m.settings_nav_teams()}
      desc={m.teams_description()}
      fullWidth
    >
      <Stack gap="4">
        <p className="text-muted-foreground text-sm">
          {m.teams_membership_rule()}
        </p>
        <AddTeamForm />

        {teams.length > 0 ? (
          <ul className="divide-y rounded-md border sm:hidden">
            {teams.map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                members={memberships.filter((mb) => mb.teamId === team.id)}
                candidates={candidates}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground rounded-md border p-6 text-center text-sm sm:hidden">
            {m.teams_none()}
          </p>
        )}

        <div className="hidden rounded-md border sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{m.teams_col_name()}</TableHead>
                <TableHead className="w-24">{m.teams_col_order()}</TableHead>
                <TableHead className="w-24">{m.teams_col_limit()}</TableHead>
                <TableHead>{m.teams_col_members()}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {teams.length > 0 ? (
                teams.map((team) => (
                  <TeamRow
                    key={team.id}
                    team={team}
                    members={memberships.filter((mb) => mb.teamId === team.id)}
                    candidates={candidates}
                  />
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    {m.teams_none()}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Stack>
    </ContentSection>
  )
}
