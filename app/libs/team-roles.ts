import { m } from '~/app/paraglide/messages'
import type { TeamMemberships } from '~/app/services/tenant-type'

/** Roles in a team, in display order. */
export const TEAM_ROLES = [
  'leader',
  'member',
  'observer',
] as const satisfies readonly TeamMemberships['role'][]

export type TeamRole = (typeof TEAM_ROLES)[number]

const TEAM_ROLE_LABELS: Record<TeamRole, () => string> = {
  leader: m.teams_member_role_leader,
  member: m.teams_member_role_member,
  observer: m.teams_member_role_observer,
}

export const teamRoleLabel = (role: TeamRole) => TEAM_ROLE_LABELS[role]()
