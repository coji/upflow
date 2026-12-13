import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import { PR_TYPES } from '~/app/libs/pr-type'
import type { HiddenPrBreakdownInput } from '~/app/libs/tenant-query.server'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  countDeployedPullRequests,
  getDeployedPullRequestReport,
} from '../deployed/+functions/queries.server'
import {
  countMergedPullRequests,
  getMergedPullRequestReport,
} from '../merged/+functions/queries.server'
import {
  countOngoingPullRequests,
  getOngoingPullRequestReport,
} from '../ongoing/+functions/queries.server'

// Pins what the Merged, Deployed and Ongoing queries return today, so the
// planned move to one shared PR query can be checked against it.

const testDir = path.join(tmpdir(), `throughput-queries-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
writeFileSync(path.join(testDir, 'data.db'), '')
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

const orgId: OrganizationId = toOrgId('test-throughput-queries')

const FROM = '2026-03-09T00:00:00Z'
const TO = '2026-03-15T23:59:59Z'
const WIP: PrFilterPattern[] = [{ target: 'title', pattern: 'wip' }]
const ALL_TYPES = [...PR_TYPES]
const BREAKDOWN: HiddenPrBreakdownInput = {
  prTypes: ['normal'],
  typesApplicable: true,
  enabledPatterns: WIP,
  filterActive: true,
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

async function seed() {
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

describe('throughput report queries', () => {
  beforeAll(async () => {
    setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
    await seed()
  })

  afterAll(async () => {
    await closeTenantDb(orgId)
    vi.unstubAllEnvs()
  })

  test('Merged', async () => {
    expect({
      default: await getMergedPullRequestReport(orgId, FROM, TO, 2),
      teamA: await getMergedPullRequestReport(orgId, FROM, TO, 2, 'team-a'),
      teamB: await getMergedPullRequestReport(orgId, FROM, TO, 2, 'team-b'),
      calendarDays: await getMergedPullRequestReport(
        orgId,
        FROM,
        TO,
        2,
        null,
        false,
      ),
      wipHiddenAllTypes: await getMergedPullRequestReport(
        orgId,
        FROM,
        TO,
        2,
        null,
        true,
        WIP,
        ALL_TYPES,
      ),
      count: await countMergedPullRequests(orgId, FROM, TO, null, BREAKDOWN),
      countTeamA: await countMergedPullRequests(
        orgId,
        FROM,
        TO,
        'team-a',
        BREAKDOWN,
      ),
    }).toMatchSnapshot()
  })

  test('Deployed', async () => {
    expect({
      default: await getDeployedPullRequestReport(orgId, FROM, TO, 3),
      teamB: await getDeployedPullRequestReport(orgId, FROM, TO, 3, 'team-b'),
      calendarDays: await getDeployedPullRequestReport(
        orgId,
        FROM,
        TO,
        3,
        null,
        false,
      ),
      wipHiddenAllTypes: await getDeployedPullRequestReport(
        orgId,
        FROM,
        TO,
        3,
        null,
        true,
        WIP,
        ALL_TYPES,
      ),
      stream: await getDeployedPullRequestReport(
        orgId,
        FROM,
        TO,
        3,
        null,
        true,
        [],
        ['normal'],
        'stream-1',
      ),
      count: await countDeployedPullRequests(orgId, FROM, TO, null, BREAKDOWN),
      countStream: await countDeployedPullRequests(
        orgId,
        FROM,
        TO,
        null,
        BREAKDOWN,
        'stream-1',
      ),
    }).toMatchSnapshot()
  })

  test('Ongoing', async () => {
    vi.useFakeTimers({
      now: new Date('2026-03-16T00:00:00Z'),
      toFake: ['Date'],
    })
    expect({
      default: await getOngoingPullRequestReport(orgId, FROM, TO),
      teamB: await getOngoingPullRequestReport(orgId, null, TO, 'team-b'),
      calendarDays: await getOngoingPullRequestReport(
        orgId,
        null,
        TO,
        null,
        false,
      ),
      count: await countOngoingPullRequests(orgId, null, TO, null, BREAKDOWN),
    }).toMatchSnapshot()
    vi.useRealTimers()
  })
})
