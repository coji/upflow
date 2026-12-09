import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import { listFilteredGithubUsers } from './queries.server'

const testDir = path.join(tmpdir(), `github-users-queries-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

const NOW = '2026-12-09T00:00:00Z'

let orgId: OrganizationId
let testCounter = 0

beforeEach(async () => {
  testCounter++
  orgId = toOrgId(`test-github-users-queries-${Date.now()}-${testCounter}`)
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('teams')
    .values([
      { id: 'server', name: 'Server', displayOrder: 2 },
      { id: 'web', name: 'Web', displayOrder: 1 },
    ])
    .execute()
  await tenantDb
    .insertInto('companyGithubUsers')
    .values(
      ['alice', 'bob'].map((login) => ({
        login,
        displayName: login,
        isActive: 1 as const,
        updatedAt: NOW,
      })),
    )
    .execute()
})

afterEach(async () => {
  await closeTenantDb(orgId)
})

describe('listFilteredGithubUsers', () => {
  test("lists each user's current teams with role, in team order", async () => {
    await getTenantDb(orgId)
      .insertInto('teamMemberships')
      .values([
        {
          id: 'm1',
          teamId: 'server',
          login: 'Alice',
          role: 'leader',
          effectiveFrom: '2026-12-01T00:00:00Z',
        },
        {
          id: 'm2',
          teamId: 'web',
          login: 'alice',
          role: 'observer',
          effectiveFrom: null,
        },
        {
          id: 'ended',
          teamId: 'web',
          login: 'bob',
          role: 'member',
          effectiveFrom: '2026-01-01T00:00:00Z',
          effectiveTo: NOW,
        },
      ])
      .execute()

    const { data } = await listFilteredGithubUsers({
      organizationId: orgId,
      search: '',
      currentPage: 1,
      pageSize: 10,
      sortBy: 'login',
      sortOrder: 'asc',
      now: NOW,
    })

    expect(data.map(({ login, teams }) => ({ login, teams }))).toEqual([
      {
        login: 'alice',
        teams: [
          { teamName: 'Web', role: 'observer' },
          { teamName: 'Server', role: 'leader' },
        ],
      },
      { login: 'bob', teams: [] },
    ])
  })
})
