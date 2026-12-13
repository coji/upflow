import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { fixtureScope } from '~/test/pr-scope-fixture'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  getCycleTimeRawData,
  listCycleTimeRepositories,
} from './queries.server'

const testDir = path.join(tmpdir(), `cycle-time-queries-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `test-cycle-time-${Date.now()}-${testCounter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

describe('cycle-time team scope', () => {
  let orgId: OrganizationId

  beforeEach(async () => {
    orgId = createFreshOrg()
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('teams')
      .values([
        { id: 'team-a', name: 'Team A' },
        { id: 'team-b', name: 'Team B' },
      ])
      .execute()
    await tenantDb
      .insertInto('repositories')
      .values(
        [
          { id: 'shared-repo', repo: 'shared', teamId: 'team-a' },
          { id: 'b-repo', repo: 'backend', teamId: 'team-b' },
        ].map((r) => ({
          ...r,
          integrationId: 'integration-1',
          provider: 'github' as const,
          owner: 'acme',
          updatedAt: '2026-01-01T00:00:00Z',
        })),
      )
      .execute()
    const prs = [
      { number: 1, repositoryId: 'shared-repo', author: 'alice' },
      { number: 2, repositoryId: 'shared-repo', author: 'bob' },
      { number: 3, repositoryId: 'b-repo', author: 'bob' },
    ]
    for (const pr of prs) {
      await tenantDb
        .insertInto('pullRequests')
        .values({
          ...pr,
          repo: pr.repositoryId,
          sourceBranch: 'feature',
          targetBranch: 'main',
          state: 'merged',
          title: `PR ${pr.number}`,
          url: `https://github.com/acme/${pr.repositoryId}/pull/${pr.number}`,
          pullRequestCreatedAt: '2026-03-01T00:00:00Z',
          mergedAt: '2026-03-02T00:00:00Z',
        })
        .execute()
    }
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  const mergedPrs = async (teamId: string | null) =>
    (
      await getCycleTimeRawData(fixtureScope(orgId, teamId), {
        basis: 'merge',
        sinceDate: '2026-01-01T00:00:00Z',
        untilDate: null,
      })
    )
      .map((r) => `${r.repositoryId}#${r.number}`)
      .sort()

  const repositoryOptions = async (teamId: string | null) =>
    (await listCycleTimeRepositories(orgId, teamId)).map((r) => r.id)

  test('without memberships, a team sees only its own repositories', async () => {
    expect(await mergedPrs('team-a')).toEqual([
      'shared-repo#1',
      'shared-repo#2',
    ])
    expect(await mergedPrs('team-b')).toEqual(['b-repo#3'])
    expect(await repositoryOptions('team-a')).toEqual(['shared-repo'])
    expect(await repositoryOptions('team-b')).toEqual(['b-repo'])
  })

  test("splits a shared repository's PRs by author and offers it to both teams", async () => {
    await getTenantDb(orgId)
      .insertInto('teamMemberships')
      .values({ id: 'm-1', teamId: 'team-b', login: 'alice', role: 'member' })
      .execute()

    expect(await mergedPrs('team-a')).toEqual(['shared-repo#2'])
    expect(await mergedPrs('team-b')).toEqual(['b-repo#3', 'shared-repo#1'])
    expect(await mergedPrs(null)).toHaveLength(3)

    expect(await repositoryOptions('team-a')).toEqual(['shared-repo'])
    expect(await repositoryOptions('team-b')).toEqual(['b-repo', 'shared-repo'])
    expect(await repositoryOptions(null)).toEqual(['b-repo', 'shared-repo'])
  })
})
