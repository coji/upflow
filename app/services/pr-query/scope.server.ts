import { prInTeam } from '~/app/services/pr-query/team-scope.server'
import {
  excludeBots,
  excludePrTitleFilters,
  filterPrTypes,
} from '~/app/services/pr-query/conditions.server'
import {
  filterCacheKeySuffix,
  loadPrFilterState,
  type PrFilterLoaderState,
} from '~/app/services/pr-title-filter/filter-state.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

/**
 * Which PRs a dashboard screen counts: the organization, the selected team,
 * and the title patterns and PR types the viewer has not chosen to show.
 */
export interface PrScope {
  organizationId: OrganizationId
  teamId: string | null
  filter: PrFilterLoaderState
}

/** The ISO 8601 UTC bounds a screen counts PRs in, both inclusive. */
export interface DateTimeRange {
  from: string
  to: string
}

export const loadPrScope = async (
  url: URL,
  organizationId: OrganizationId,
  teamId: string | null,
): Promise<PrScope> => ({
  organizationId,
  teamId,
  filter: await loadPrFilterState(url, organizationId),
})

export const prScopeCacheKey = (scope: PrScope): string =>
  `team=${scope.teamId ?? 'all'}:${filterCacheKeySuffix(scope.filter)}`

/**
 * PRs of the scope's team, joined with their repository and author. Nothing
 * else is filtered: most screens want `scopedPullRequests`.
 */
export const teamPullRequests = (scope: PrScope) =>
  getTenantDb(scope.organizationId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers', (join) =>
      join.onRef(
        (eb) => eb.fn('lower', ['pullRequests.author']),
        '=',
        (eb) => eb.fn('lower', ['companyGithubUsers.login']),
      ),
    )
    .where(prInTeam(scope.teamId, 'prCreatedAt'))

/**
 * `teamPullRequests` without bot authors. Title patterns and PR types are not
 * applied, so the hidden-PR counts can be taken from the same rows.
 */
export const scopedPullRequests = (scope: PrScope) =>
  teamPullRequests(scope).where(excludeBots)

export type ScopedPullRequestQuery = ReturnType<typeof teamPullRequests>

/** `scopedPullRequests` with the scope's title patterns and PR types applied. */
export const visiblePullRequests = (scope: PrScope) =>
  withFilter(scopedPullRequests(scope), scope)

/** Applies the scope's title patterns and PR types to `prs`. */
export const withFilter = (prs: ScopedPullRequestQuery, scope: PrScope) =>
  prs
    .where(excludePrTitleFilters(scope.filter.normalizedPatterns))
    .where(filterPrTypes(scope.filter.prTypes))
