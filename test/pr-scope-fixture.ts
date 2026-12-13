import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import { PR_TYPES, type PrType } from '~/app/libs/pr-type'
import type { PrScope } from '~/app/services/pr-query/scope.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

// One tenant's worth of PRs that exercises every condition `PrScope` applies:
// a bot author, a title pattern, a release PR, PRs out of range, open and
// closed PRs, a team through a repository and a team through a membership,
// complexity feedback and a release stream. Dashboard query tests seed it and
// snapshot what each query returns.

/** The week the fixture's in-range PRs fall in, as ISO 8601 UTC bounds. */
export const FIXTURE_FROM = '2026-03-09T00:00:00Z'
export const FIXTURE_TO = '2026-03-15T23:59:59Z'
export const WIP: PrFilterPattern[] = [{ target: 'title', pattern: 'wip' }]
export const ALL_TYPES = [...PR_TYPES]

export function fixtureScope(
  organizationId: OrganizationId,
  teamId: string | null = null,
  patterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = ['normal'],
): PrScope {
  return {
    organizationId,
    teamId,
    filter: {
      showFiltered: false,
      normalizedPatterns: patterns,
      enabledPatterns: patterns,
      filterActive: patterns.length > 0,
      prTypes,
    },
  }
}

type PrRow = {
  number: number
  repositoryId: string
  author: string
  title?: string
  state?: 'open' | 'closed' | 'merged'
  firstCommittedAt?: string | null
  pullRequestCreatedAt: string
  firstReviewedAt?: string | null
  mergedAt?: string | null
  releasedAt?: string | null
  prType?: 'normal' | 'release' | 'template-merge' | 'dependency' | null
  sourceBranch?: string
}

const PRS: PrRow[] = [
  // In range everywhere, with feedback and a release stream
  {
    number: 1,
    repositoryId: 'repo-a',
    author: 'alice',
    firstCommittedAt: '2026-03-04T01:00:00Z',
    pullRequestCreatedAt: '2026-03-05T01:00:00Z',
    firstReviewedAt: '2026-03-06T01:00:00Z',
    mergedAt: '2026-03-10T01:00:00Z',
    releasedAt: '2026-03-12T01:00:00Z',
    prType: 'normal',
  },
  // Team B through bob's membership, released after the range
  {
    number: 2,
    repositoryId: 'repo-b',
    author: 'Bob',
    pullRequestCreatedAt: '2026-03-10T03:00:00Z',
    mergedAt: '2026-03-11T03:00:00Z',
    releasedAt: '2026-03-20T03:00:00Z',
  },
  // Bot author
  {
    number: 3,
    repositoryId: 'repo-a',
    author: 'renovate[bot]',
    pullRequestCreatedAt: '2026-03-10T00:00:00Z',
    mergedAt: '2026-03-11T00:00:00Z',
    releasedAt: '2026-03-12T00:00:00Z',
    prType: 'dependency',
  },
  // Hidden by the title pattern
  {
    number: 4,
    repositoryId: 'repo-a',
    author: 'alice',
    title: 'WIP: experiment',
    pullRequestCreatedAt: '2026-03-09T05:00:00Z',
    mergedAt: '2026-03-12T05:00:00Z',
    releasedAt: '2026-03-13T05:00:00Z',
  },
  // Release PR, hidden by the default PR types
  {
    number: 5,
    repositoryId: 'repo-a',
    author: 'alice',
    title: 'Release v1.2.0',
    pullRequestCreatedAt: '2026-03-13T00:00:00Z',
    mergedAt: '2026-03-13T02:00:00Z',
    releasedAt: '2026-03-13T02:00:00Z',
    prType: 'release',
  },
  // Merged after the range
  {
    number: 6,
    repositoryId: 'repo-a',
    author: 'alice',
    pullRequestCreatedAt: '2026-03-16T00:00:00Z',
    mergedAt: '2026-03-20T00:00:00Z',
    releasedAt: '2026-03-21T00:00:00Z',
  },
  // Open, created in range
  {
    number: 7,
    repositoryId: 'repo-a',
    author: 'carol',
    state: 'open',
    pullRequestCreatedAt: '2026-03-11T00:00:00Z',
  },
  // Open, created before the range
  {
    number: 8,
    repositoryId: 'repo-b',
    author: 'Bob',
    state: 'open',
    pullRequestCreatedAt: '2026-03-01T00:00:00Z',
  },
  // Closed without merging, created in range
  {
    number: 9,
    repositoryId: 'repo-a',
    author: 'alice',
    state: 'closed',
    pullRequestCreatedAt: '2026-03-10T00:00:00Z',
  },
  // Released only through the stream
  {
    number: 10,
    repositoryId: 'repo-a',
    author: 'carol',
    firstCommittedAt: '2026-03-02T00:00:00Z',
    pullRequestCreatedAt: '2026-03-03T00:00:00Z',
    mergedAt: '2026-03-09T00:00:00Z',
  },
]

export async function seedPrScopeFixture(orgId: OrganizationId) {
  const db = getTenantDb(orgId)
  await db
    .insertInto('teams')
    .values([
      { id: 'team-a', name: 'Team A', displayOrder: 0 },
      { id: 'team-b', name: 'Team B', displayOrder: 1 },
    ])
    .execute()
  await db
    .insertInto('teamMemberships')
    .values([{ id: 'm-bob', teamId: 'team-b', login: 'bob', role: 'member' }])
    .execute()
  await db
    .insertInto('repositories')
    .values([
      {
        id: 'repo-a',
        integrationId: 'integration-1',
        provider: 'github',
        owner: 'acme',
        repo: 'app',
        teamId: 'team-a',
        updatedAt: '2026-03-01T00:00:00Z',
      },
      {
        id: 'repo-b',
        integrationId: 'integration-1',
        provider: 'github',
        owner: 'acme',
        repo: 'api',
        teamId: null,
        updatedAt: '2026-03-01T00:00:00Z',
      },
    ])
    .execute()
  await db
    .insertInto('companyGithubUsers')
    .values([
      {
        login: 'alice',
        displayName: 'Alice Anderson',
        type: 'User',
        githubUserId: null,
        isActive: 1,
        lastActivityAt: null,
        userId: null,
        updatedAt: '2026-03-01T00:00:00Z',
      },
      {
        login: 'renovate[bot]',
        displayName: 'Renovate',
        type: 'Bot',
        githubUserId: null,
        isActive: 0,
        lastActivityAt: null,
        userId: null,
        updatedAt: '2026-03-01T00:00:00Z',
      },
      {
        login: 'bob',
        displayName: 'Bob Brown',
        type: null,
        githubUserId: null,
        isActive: 1,
        lastActivityAt: null,
        userId: null,
        updatedAt: '2026-03-01T00:00:00Z',
      },
    ])
    .execute()
  await db
    .insertInto('pullRequests')
    .values(
      PRS.map((pr) => ({
        repo: pr.repositoryId === 'repo-a' ? 'app' : 'api',
        number: pr.number,
        sourceBranch: pr.sourceBranch ?? `feature/pr-${pr.number}`,
        targetBranch: 'main',
        state: pr.state ?? 'merged',
        author: pr.author,
        title: pr.title ?? `PR ${pr.number}`,
        url: `https://github.com/acme/x/pull/${pr.number}`,
        firstCommittedAt: pr.firstCommittedAt ?? null,
        pullRequestCreatedAt: pr.pullRequestCreatedAt,
        firstReviewedAt: pr.firstReviewedAt ?? null,
        mergedAt: pr.mergedAt ?? null,
        closedAt:
          pr.mergedAt ??
          (pr.state === 'closed' ? '2026-03-12T00:00:00Z' : null),
        releasedAt: pr.releasedAt ?? null,
        repositoryId: pr.repositoryId,
        complexity: 'M',
        complexityReason: 'reason',
        riskAreas: null,
        prType: pr.prType ?? null,
      })),
    )
    .execute()
  await db
    .insertInto('pullRequestFeedbacks')
    .values({
      pullRequestNumber: 1,
      repositoryId: 'repo-a',
      originalComplexity: 'M',
      correctedComplexity: 'S',
      reason: 'small diff',
      feedbackBy: 'user-1',
      feedbackByLogin: 'alice',
      createdAt: '2026-03-12T00:00:00Z',
      updatedAt: '2026-03-12T00:00:00Z',
    })
    .execute()
  await db
    .insertInto('releaseStreams')
    .values({
      id: 'stream-1',
      repositoryId: 'repo-a',
      name: 'production',
      detectionMethod: 'tags',
      detectionKey: 'v*',
    })
    .execute()
  await db
    .insertInto('pullRequestReleaseStreams')
    .values([
      {
        repositoryId: 'repo-a',
        pullRequestNumber: 1,
        releaseStreamId: 'stream-1',
        releasedAt: '2026-03-15T01:00:00Z',
      },
      {
        repositoryId: 'repo-a',
        pullRequestNumber: 10,
        releaseStreamId: 'stream-1',
        releasedAt: '2026-03-14T00:00:00Z',
      },
    ])
    .execute()
}
