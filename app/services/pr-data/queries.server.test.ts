import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import { getPullRequestReport } from './queries.server'

const testDir = path.join(tmpdir(), `batch-queries-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let orgId: OrganizationId
let counter = 0

beforeEach(async () => {
  counter++
  orgId = toOrgId(`test-batch-queries-${Date.now()}-${counter}`)
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('teams')
    .values([
      { id: 'team-a', name: 'Team A', displayOrder: 1 },
      { id: 'team-b', name: 'Team B', displayOrder: 2 },
    ])
    .execute()
  await tenantDb
    .insertInto('repositories')
    .values({
      id: 'shared',
      teamId: 'team-a',
      integrationId: 'integration-1',
      provider: 'github',
      owner: 'acme',
      repo: 'shared',
      releaseDetectionMethod: 'branch',
      releaseDetectionKey: 'production',
      updatedAt: '2026-01-01T00:00:00Z',
    })
    .execute()
  await tenantDb
    .insertInto('pullRequests')
    .values(
      [
        { number: 1, author: 'member-b' },
        { number: 2, author: 'outsider' },
        { number: 3, author: 'both' },
      ].map(({ number, author }) => ({
        repo: 'shared',
        number,
        sourceBranch: 'feature',
        targetBranch: 'main',
        state: 'open',
        author,
        title: `PR ${number}`,
        url: `https://github.com/acme/shared/pull/${number}`,
        pullRequestCreatedAt: '2026-06-01T00:00:00Z',
        repositoryId: 'shared',
      })),
    )
    .execute()
  await tenantDb
    .insertInto('teamMemberships')
    .values(
      [
        { teamId: 'team-b', login: 'member-b' },
        { teamId: 'team-a', login: 'both' },
        { teamId: 'team-b', login: 'both' },
      ].map((m) => ({ id: crypto.randomUUID(), role: 'member', ...m })),
    )
    .execute()
})

afterEach(async () => {
  await closeTenantDb(orgId)
})

describe('getPullRequestReport', () => {
  test('team follows the author membership, falling back to the repository', async () => {
    const rows = await getPullRequestReport(orgId)
    const teamByNumber = Object.fromEntries(rows.map((r) => [r.number, r.team]))
    expect(teamByNumber).toEqual({
      1: 'Team B',
      2: 'Team A',
      3: 'Team A, Team B',
    })
  })
})
