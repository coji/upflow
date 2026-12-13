import { sql } from 'kysely'
import {
  type PrTeamSource,
  prTeamNames,
  prTeamSource,
} from '~/app/services/pr-query/team-scope.server'
import { getTenantDb, getTenantRawDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export interface ExportRow {
  repo: string
  number: number
  title: string
  url: string
  state: string
  author: string
  source_branch: string
  target_branch: string
  first_committed_at: string | null
  pull_request_created_at: string
  first_reviewed_at: string | null
  merged_at: string | null
  closed_at: string | null
  released_at: string | null
  coding_time: number | null
  pickup_time: number | null
  review_time: number | null
  deploy_time: number | null
  total_time: number | null
  additions: number | null
  deletions: number | null
  changed_files: number | null
  complexity: string | null
  complexity_reason: string | null
  corrected_complexity: string | null
  author_display_name: string | null
  author_is_active: number | null
  author_is_bot: number | null
  /** The PR's teams under `prInTeam`, joined with ", " in display order. */
  team_name: string | null
  team_source: PrTeamSource | null
  reviewers: string
  raw_pull_request?: string | null
  raw_commits?: string | null
  raw_reviews?: string | null
  raw_discussions?: string | null
  raw_timeline_items?: string | null
}

function exportQuery(organizationId: OrganizationId, includeRaw: boolean) {
  const query = getTenantDb(organizationId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .leftJoin('companyGithubUsers as gu', (join) =>
      join.on((eb) =>
        eb(
          eb.fn('lower', ['pullRequests.author']),
          '=',
          eb.fn('lower', ['gu.login']),
        ),
      ),
    )
    .leftJoin('pullRequestFeedbacks as pf', (join) =>
      join
        .onRef('pf.pullRequestNumber', '=', 'pullRequests.number')
        .onRef('pf.repositoryId', '=', 'pullRequests.repositoryId'),
    )
    .select((eb) => [
      sql<string>`${sql.ref('repositories.owner')} || '/' || ${sql.ref('repositories.repo')}`.as(
        'repo',
      ),
      'pullRequests.number',
      'pullRequests.title',
      'pullRequests.url',
      'pullRequests.state',
      'pullRequests.author',
      'pullRequests.sourceBranch',
      'pullRequests.targetBranch',
      'pullRequests.firstCommittedAt',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.firstReviewedAt',
      'pullRequests.mergedAt',
      'pullRequests.closedAt',
      'pullRequests.releasedAt',
      'pullRequests.codingTime',
      'pullRequests.pickupTime',
      'pullRequests.reviewTime',
      'pullRequests.deployTime',
      'pullRequests.totalTime',
      'pullRequests.additions',
      'pullRequests.deletions',
      'pullRequests.changedFiles',
      'pullRequests.complexity',
      'pullRequests.complexityReason',
      'pf.correctedComplexity',
      'gu.displayName as authorDisplayName',
      'gu.isActive as authorIsActive',
      eb
        .case()
        .when('gu.type', '=', 'Bot')
        .then(sql.lit(1))
        .else(sql.lit(0))
        .end()
        .as('authorIsBot'),
      prTeamNames('prCreatedAt')(eb).as('teamName'),
      prTeamSource('prCreatedAt')(eb).as('teamSource'),
      eb
        .selectFrom('pullRequestReviews as rv')
        .leftJoin('companyGithubUsers as rgu', (join) =>
          join.on((jeb) =>
            jeb(
              jeb.fn('lower', ['rv.reviewer']),
              '=',
              jeb.fn('lower', ['rgu.login']),
            ),
          ),
        )
        .leftJoin('pullRequestReviewers as prr', (join) =>
          join
            .onRef('prr.pullRequestNumber', '=', 'rv.pullRequestNumber')
            .onRef('prr.repositoryId', '=', 'rv.repositoryId')
            .onRef('prr.reviewer', '=', 'rv.reviewer'),
        )
        .whereRef('rv.pullRequestNumber', '=', 'pullRequests.number')
        .whereRef('rv.repositoryId', '=', 'pullRequests.repositoryId')
        .select((reb) =>
          reb
            .fn<string>('json_group_array', [
              reb.fn('json_object', [
                sql.lit('login'),
                'rv.reviewer',
                sql.lit('display_name'),
                reb.fn.coalesce('rgu.displayName', 'rv.reviewer'),
                sql.lit('is_bot'),
                reb
                  .case()
                  .when('rgu.type', '=', 'Bot')
                  .then(sql.lit(1))
                  .else(sql.lit(0))
                  .end(),
                sql.lit('requested_at'),
                'prr.requestedAt',
                sql.lit('reviewed_at'),
                'rv.submittedAt',
                sql.lit('state'),
                'rv.state',
              ]),
            ])
            .as('reviewers'),
        )
        .as('reviewers'),
    ])
    .orderBy('pullRequests.pullRequestCreatedAt', 'desc')

  if (!includeRaw) return query
  return query
    .leftJoin('githubRawData as grd', (join) =>
      join
        .onRef('grd.pullRequestNumber', '=', 'pullRequests.number')
        .onRef('grd.repositoryId', '=', 'pullRequests.repositoryId'),
    )
    .select([
      'grd.pullRequest as rawPullRequest',
      'grd.commits as rawCommits',
      'grd.reviews as rawReviews',
      'grd.discussions as rawDiscussions',
      'grd.timelineItems as rawTimelineItems',
    ])
}

/**
 * Streams the export rows. The query is built with Kysely so the team
 * columns share `prInTeam`'s rule, then run on the raw connection to stream
 * without buffering. CamelCasePlugin compiles every column and alias to
 * snake_case, which gives the `ExportRow` keys.
 */
export function iterateExportRows(
  organizationId: OrganizationId,
  options: { includeRaw?: boolean } = {},
): IterableIterator<ExportRow> {
  const compiled = exportQuery(
    organizationId,
    options.includeRaw ?? false,
  ).compile()
  return getTenantRawDb(organizationId)
    .prepare(compiled.sql)
    .iterate(...compiled.parameters) as IterableIterator<ExportRow>
}
