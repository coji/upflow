import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_ALLOWED_PR_TYPES } from '~/app/services/pr-query/conditions.server'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { fixtureScope } from '~/test/pr-scope-fixture'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import { getDeployedPullRequestReport } from '../../../throughput/deployed/+functions/queries.server'
import {
  getCycleTimeRawData,
  listCycleTimeReleaseStreams,
} from './queries.server'

const testDir = path.join(tmpdir(), `release-stream-scope-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `test-stream-scope-${Date.now()}-${testCounter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

const MERGED_AT = '2026-03-02T00:00:00Z'

async function seed(orgId: OrganizationId) {
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('repositories')
    .values(
      ['mono', 'single'].map((id) => ({
        id,
        repo: id,
        integrationId: 'integration-1',
        provider: 'github' as const,
        owner: 'acme',
        updatedAt: '2026-01-01T00:00:00Z',
      })),
    )
    .execute()
  await tenantDb
    .insertInto('releaseStreams')
    .values(
      [
        { id: 's-web', repositoryId: 'mono', name: 'web', displayOrder: 0 },
        { id: 's-api', repositoryId: 'mono', name: 'api', displayOrder: 1 },
        {
          id: 's-one',
          repositoryId: 'single',
          name: 'default',
          displayOrder: 0,
        },
      ].map((s) => ({
        ...s,
        detectionMethod: 'tags' as const,
        detectionKey: '.*',
        pathFilter: null,
      })),
    )
    .execute()
  const prs = [
    { number: 1, releasedAt: '2026-03-03T00:00:00Z' },
    { number: 2, releasedAt: '2026-03-03T00:00:00Z' },
    { number: 3, releasedAt: '2026-03-05T00:00:00Z' },
  ]
  for (const pr of prs) {
    await tenantDb
      .insertInto('pullRequests')
      .values({
        repositoryId: 'mono',
        repo: 'mono',
        number: pr.number,
        sourceBranch: 'feature',
        targetBranch: 'main',
        state: 'merged',
        author: 'alice',
        title: `PR ${pr.number}`,
        url: `https://github.com/acme/mono/pull/${pr.number}`,
        firstCommittedAt: '2026-03-01T00:00:00Z',
        pullRequestCreatedAt: '2026-03-01T00:00:00Z',
        mergedAt: MERGED_AT,
        releasedAt: pr.releasedAt,
        deployTime: 1,
        totalTime: 2,
      })
      .execute()
  }
  await tenantDb
    .insertInto('pullRequestReleaseStreams')
    .values(
      [
        {
          pullRequestNumber: 1,
          releaseStreamId: 's-web',
          releasedAt: '2026-03-03T00:00:00Z',
        },
        {
          pullRequestNumber: 2,
          releaseStreamId: 's-web',
          releasedAt: '2026-03-03T00:00:00Z',
        },
        {
          pullRequestNumber: 2,
          releaseStreamId: 's-api',
          releasedAt: '2026-03-05T00:00:00Z',
        },
        {
          pullRequestNumber: 3,
          releaseStreamId: 's-api',
          releasedAt: '2026-03-05T00:00:00Z',
        },
      ].map((r) => ({ ...r, repositoryId: 'mono' })),
    )
    .execute()
}

describe('release stream scope on dashboards', () => {
  let orgId: OrganizationId

  beforeEach(async () => {
    orgId = createFreshOrg()
    await seed(orgId)
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  const cycleTime = async (
    basis: 'merge' | 'release',
    releaseStreamId: string | null,
  ) =>
    (
      await getCycleTimeRawData(fixtureScope(orgId), {
        basis,
        sinceDate: '2026-01-01T00:00:00Z',
        untilDate: null,
        repositoryId: 'mono',
        releaseStreamId,
      })
    )
      .map((r) => ({
        number: r.number,
        releasedAt: r.releasedAt,
        deployTime: r.deployTime,
        totalTime: r.totalTime,
      }))
      .sort((a, b) => a.number - b.number)

  test('without a stream, rows are the PRs with their stored times', async () => {
    expect(await cycleTime('release', null)).toEqual([
      {
        number: 1,
        releasedAt: '2026-03-03T00:00:00Z',
        deployTime: 1,
        totalTime: 2,
      },
      {
        number: 2,
        releasedAt: '2026-03-03T00:00:00Z',
        deployTime: 1,
        totalTime: 2,
      },
      {
        number: 3,
        releasedAt: '2026-03-05T00:00:00Z',
        deployTime: 1,
        totalTime: 2,
      },
    ])
  })

  test('a stream keeps its PRs and measures release with the stream release time', async () => {
    expect(await cycleTime('release', 's-api')).toEqual([
      {
        number: 2,
        releasedAt: '2026-03-05T00:00:00Z',
        deployTime: 3,
        totalTime: 4,
      },
      {
        number: 3,
        releasedAt: '2026-03-05T00:00:00Z',
        deployTime: 3,
        totalTime: 4,
      },
    ])
    expect((await cycleTime('merge', 's-web')).map((r) => r.number)).toEqual([
      1, 2,
    ])
  })

  test('the release period is cut by the stream release time', async () => {
    const rows = await getCycleTimeRawData(fixtureScope(orgId), {
      basis: 'release',
      sinceDate: '2026-03-04T00:00:00Z',
      untilDate: null,
      repositoryId: 'mono',
      releaseStreamId: 's-api',
    })
    expect(rows.map((r) => r.number).sort()).toEqual([2, 3])
    const all = await getCycleTimeRawData(fixtureScope(orgId), {
      basis: 'release',
      sinceDate: '2026-03-04T00:00:00Z',
      untilDate: null,
      repositoryId: 'mono',
    })
    expect(all.map((r) => r.number)).toEqual([3])
  })

  test('stream options exist only for repositories with two or more streams', async () => {
    expect(
      (await listCycleTimeReleaseStreams(orgId, 'mono')).map((s) => s.id),
    ).toEqual(['s-web', 's-api'])
    expect(await listCycleTimeReleaseStreams(orgId, 'single')).toEqual([])
    expect(await listCycleTimeReleaseStreams(orgId, null)).toEqual([])
  })

  test('Deployed counts a stream by its own release time', async () => {
    const deployed = async (releaseStreamId: string | null) =>
      (
        await getDeployedPullRequestReport(
          {
            organizationId: orgId,
            teamId: null,
            filter: {
              showFiltered: false,
              normalizedPatterns: [],
              enabledPatterns: [],
              filterActive: false,
              prTypes: DEFAULT_ALLOWED_PR_TYPES,
            },
          },
          {
            from: '2026-03-04T00:00:00Z',
            to: '2026-03-10T00:00:00Z',
            releaseStreamId,
          },
          { objective: 3, businessDaysOnly: false },
        )
      )
        .map((r) => [r.number, r.releasedAt, r.deployTime])
        .sort()
    expect(await deployed(null)).toEqual([[3, '2026-03-05T00:00:00Z', 3]])
    expect(await deployed('s-api')).toEqual([
      [2, '2026-03-05T00:00:00Z', 3],
      [3, '2026-03-05T00:00:00Z', 3],
    ])
    expect(await deployed('s-web')).toEqual([])
  })
})
