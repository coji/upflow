import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import type { PrType } from '~/app/libs/pr-type'
import type { HiddenPrBreakdownInput } from '~/app/services/pr-query/conditions.server'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import {
  ALL_TYPES,
  FIXTURE_FROM,
  fixtureScope,
  seedPrScopeFixture,
  WIP,
} from '~/test/pr-scope-fixture'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  countWipCyclePullRequests,
  getPRSizeDistribution,
  getQueueHistoryRawData,
  getWipCycleRawData,
} from './queries.server'

// Pins what the Reviews queries return for the shared fixture, so a change to
// how they select PRs shows up as a snapshot diff.

const testDir = path.join(tmpdir(), `reviews-scope-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
writeFileSync(path.join(testDir, 'data.db'), '')
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

const orgId: OrganizationId = toOrgId('test-reviews-scope')

const scope = (
  teamId: string | null = null,
  patterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = ['normal'],
) => fixtureScope(orgId, teamId, patterns, prTypes)

const BREAKDOWN: HiddenPrBreakdownInput = {
  prTypes: ['normal'],
  typesApplicable: true,
  enabledPatterns: WIP,
  filterActive: true,
}

/** Review data the shared fixture leaves out: sizes, review times, requests. */
async function seedReviews() {
  const db = getTenantDb(orgId)
  for (const number of [1, 2, 3, 4, 5]) {
    await db
      .updateTable('pullRequests')
      .set({ additions: number * 10, deletions: number, reviewTime: number })
      .where('number', '=', number)
      .execute()
  }
  await db
    .insertInto('pullRequestReviewers')
    .values(
      [
        [1, 'repo-a', 'bob', '2026-03-05T02:00:00Z'],
        [2, 'repo-b', 'alice', '2026-03-10T04:00:00Z'],
        [3, 'repo-a', 'alice', '2026-03-10T01:00:00Z'],
        [4, 'repo-a', 'bob', '2026-03-09T06:00:00Z'],
        [7, 'repo-a', 'bob', '2026-03-11T01:00:00Z'],
      ].map(([pullRequestNumber, repositoryId, reviewer, requestedAt]) => ({
        pullRequestNumber: pullRequestNumber as number,
        repositoryId: repositoryId as string,
        reviewer: reviewer as string,
        requestedAt: requestedAt as string,
      })),
    )
    .execute()
  await db
    .insertInto('pullRequestReviews')
    .values([
      {
        id: 'r1',
        pullRequestNumber: 1,
        repositoryId: 'repo-a',
        reviewer: 'bob',
        state: 'APPROVED',
        submittedAt: '2026-03-06T01:00:00Z',
        url: 'https://github.com/acme/app/pull/1#r1',
      },
      {
        id: 'r2',
        pullRequestNumber: 4,
        repositoryId: 'repo-a',
        reviewer: 'bob',
        state: 'COMMENTED',
        submittedAt: '2026-03-10T01:00:00Z',
        url: 'https://github.com/acme/app/pull/4#r2',
      },
    ])
    .execute()
}

describe('reviews queries', () => {
  beforeAll(async () => {
    setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
    await seedPrScopeFixture(orgId)
    await seedReviews()
  })

  afterAll(async () => {
    await closeTenantDb(orgId)
    vi.unstubAllEnvs()
  })

  test('queue history', async () => {
    vi.useFakeTimers({
      now: new Date('2026-03-16T00:00:00Z'),
      toFake: ['Date'],
    })
    expect({
      default: await getQueueHistoryRawData(scope(), FIXTURE_FROM),
      teamA: await getQueueHistoryRawData(scope('team-a'), FIXTURE_FROM),
      wipHiddenAllTypes: await getQueueHistoryRawData(
        scope(null, WIP, ALL_TYPES),
        FIXTURE_FROM,
      ),
    }).toMatchSnapshot()
    vi.useRealTimers()
  })

  test('wip cycle and sizes', async () => {
    expect({
      wip: await getWipCycleRawData(scope(), FIXTURE_FROM),
      wipTeamB: await getWipCycleRawData(scope('team-b'), FIXTURE_FROM),
      wipHiddenAllTypes: await getWipCycleRawData(
        scope(null, WIP, ALL_TYPES),
        FIXTURE_FROM,
      ),
      sizes: await getPRSizeDistribution(scope(), FIXTURE_FROM),
      sizesTeamA: await getPRSizeDistribution(scope('team-a'), FIXTURE_FROM),
      sizesHiddenAllTypes: await getPRSizeDistribution(
        scope(null, WIP, ALL_TYPES),
        FIXTURE_FROM,
      ),
      count: await countWipCyclePullRequests(scope(), FIXTURE_FROM, BREAKDOWN),
    }).toMatchSnapshot()
  })
})
