import { requireOrgMember } from '~/app/services/auth.server'
import { getOrganizationDisplaySettings } from '~/app/services/display-settings.server'
import { enforceSessionRequestLimit } from '~/app/services/session-rate-limit.server'
import { runWithLocale } from '~/app/libs/locale.server'
import { getSelectedTeam } from '~/app/libs/team-cookie.server'
import { listTeams } from '~/app/services/team-queries.server'
import type { Route } from '../routes/$orgSlug/+types/_layout'
import {
  durationBasisContext,
  orgContext,
  teamContext,
  timezoneContext,
} from './context'

export const orgMemberMiddleware: Route.MiddlewareFunction = async (
  { request, params, context, url },
  next,
) => {
  const org = await requireOrgMember(request, params.orgSlug)
  context.set(orgContext, org)
  enforceSessionRequestLimit(org)
  const { timezone, locale, durationBasis } =
    await getOrganizationDisplaySettings(org.organization.id)
  context.set(timezoneContext, timezone)
  context.set(durationBasisContext, durationBasis)

  const teams = await listTeams(org.organization.id)
  const teamFromUrl = url.searchParams.get('team')
  const teamFromCookie = getSelectedTeam(request)
  const selectedTeamId =
    [teamFromUrl, teamFromCookie].find(
      (id) => id && teams.some((t) => t.id === id),
    ) ?? null
  context.set(teamContext, selectedTeamId)

  return runWithLocale(locale, next)
}
