import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import { Stack } from '~/app/components/ui/stack'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadHiddenPrSummary,
  filterCacheKeySuffix,
  loadPrFilterState,
} from '~/app/services/pr-title-filter/filter-state.server'
import { orgContext, teamContext } from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { listTeams } from '~/app/services/team-queries.server'
import { getOrgCachedData } from '~/app/services/cache.server'
import { TeamStacksChart } from './+components/team-stacks-chart'
import {
  DEFAULT_PERSONAL_LIMIT,
  aggregateTeamStacks,
} from './+functions/aggregate-stacks'
import {
  countOpenPullRequests,
  getOpenPullRequestReviews,
  getOpenPullRequests,
  getPendingReviewAssignments,
  getTeamPeople,
} from './+functions/stacks.server'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)

  const teamParam = context.get(teamContext)

  const teams = await listTeams(organization.id)
  const selectedTeam = teamParam
    ? (teams.find((t) => t.id === teamParam) ?? null)
    : null
  const teamId = selectedTeam?.id ?? null
  const personalLimit = selectedTeam
    ? selectedTeam.personalLimit
    : teams.length > 0
      ? Math.max(...teams.map((t) => t.personalLimit))
      : DEFAULT_PERSONAL_LIMIT

  const filter = await loadPrFilterState(url, organization.id)
  const hideDrafts = url.searchParams.get('hideDrafts') === '1'

  const now = new Date().toISOString()
  const cacheKey = `workload:${teamId ?? 'all'}:${filterCacheKeySuffix(filter)}:hd=${hideDrafts ? '1' : '0'}`
  const SIXTY_SECONDS = 60 * 1000

  const [[openPRs, pendingReviews, reviewHistory, teamPeople], hiddenPrs] =
    await Promise.all([
      getOrgCachedData(
        organization.id,
        cacheKey,
        () =>
          Promise.all([
            getOpenPullRequests(
              organization.id,
              teamId,
              now,
              filter.normalizedPatterns,
              hideDrafts,
              filter.prTypes,
            ),
            getPendingReviewAssignments(
              organization.id,
              teamId,
              now,
              filter.normalizedPatterns,
              hideDrafts,
              filter.prTypes,
            ),
            getOpenPullRequestReviews(
              organization.id,
              teamId,
              now,
              filter.normalizedPatterns,
              hideDrafts,
              filter.prTypes,
            ),
            getTeamPeople(organization.id, teamId, now),
          ]),
        SIXTY_SECONDS,
      ),
      loadHiddenPrSummary(
        filter,
        (breakdown) =>
          countOpenPullRequests(organization.id, teamId, now, breakdown),
        { hideDrafts },
      ),
    ])

  return {
    openPRs,
    pendingReviews,
    reviewHistory,
    teamPeople,
    personalLimit,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export const clientLoader = async ({
  serverLoader,
}: Route.ClientLoaderArgs) => {
  const {
    openPRs,
    pendingReviews,
    reviewHistory,
    teamPeople,
    personalLimit,
    hiddenPrs,
    isAdmin,
  } = await serverLoader()

  return {
    teamStacks: aggregateTeamStacks({
      openPRs,
      pendingReviews,
      reviewHistory,
      teamPeople,
      personalLimit,
    }),
    hiddenPrs,
    isAdmin,
  }
}
clientLoader.hydrate = true as const

export function HydrateFallback() {
  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Review Stacks</PageHeaderTitle>
          <PageHeaderDescription>
            {m.workload_description()}
          </PageHeaderDescription>
        </PageHeaderHeading>
      </PageHeader>
    </Stack>
  )
}

export default function ReviewStacksPage({
  loaderData: { teamStacks, hiddenPrs, isAdmin },
}: Route.ComponentProps) {
  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Review Stacks</PageHeaderTitle>
          <PageHeaderDescription>
            {m.workload_description()}
          </PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions>
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
        </PageHeaderActions>
      </PageHeader>

      <TeamStacksChart data={teamStacks} />
    </Stack>
  )
}
