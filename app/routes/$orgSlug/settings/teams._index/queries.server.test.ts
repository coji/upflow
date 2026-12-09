import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { TeamRole } from '~/app/libs/team-roles'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  listCurrentTeamMemberships,
  listMemberCandidates,
} from './queries.server'

const testDir = path.join(tmpdir(), `teams-queries-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let orgId: OrganizationId
let testCounter = 0

const user = (
  login: string,
  displayName: string,
  { type, isActive }: { type: string | null; isActive: 0 | 1 },
) => ({ login, displayName, type, isActive, updatedAt: '2026-12-01T00:00:00Z' })

beforeEach(async () => {
  testCounter++
  orgId = toOrgId(`test-teams-queries-${Date.now()}-${testCounter}`)
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('teams')
    .values({ id: 'team-a', name: 'Team A' })
    .execute()
  await tenantDb
    .insertInto('companyGithubUsers')
    .values([
      user('zoe', 'Zoe', { type: 'User', isActive: 0 }),
      user('yuki', 'Yuki', { type: null, isActive: 1 }),
      user('amy', 'Amy', { type: null, isActive: 0 }),
      user('ci-bot', 'CI', { type: 'Bot', isActive: 1 }),
    ])
    .execute()
})

afterEach(async () => {
  await closeTenantDb(orgId)
})

describe('listMemberCandidates', () => {
  test('lists non-bot users, those allowed to log in first, then by name', async () => {
    expect(await listMemberCandidates(orgId)).toEqual([
      { login: 'yuki', displayName: 'Yuki' },
      { login: 'amy', displayName: 'Amy' },
      { login: 'zoe', displayName: 'Zoe' },
    ])
  })
})

describe('listCurrentTeamMemberships', () => {
  test('lists memberships active now, leaders first, with display names', async () => {
    await getTenantDb(orgId)
      .insertInto('teamMemberships')
      .values(
        (
          [
            { id: 'm1', login: 'zoe', role: 'member', effectiveFrom: null },
            { id: 'm2', login: 'yuki', role: 'leader', effectiveFrom: null },
            { id: 'm3', login: 'Amy', role: 'member', effectiveFrom: null },
            { id: 'm4', login: 'gone', role: 'observer', effectiveFrom: null },
            {
              id: 'ended',
              login: 'zoe',
              role: 'leader',
              effectiveFrom: '2026-01-01T00:00:00Z',
              effectiveTo: '2026-12-01T00:00:00Z',
            },
            {
              id: 'later',
              login: 'amy',
              role: 'leader',
              effectiveFrom: '2026-12-10T00:00:00Z',
            },
          ] satisfies {
            id: string
            login: string
            role: TeamRole
            effectiveFrom: string | null
            effectiveTo?: string
          }[]
        ).map((row) => ({ effectiveTo: null, ...row, teamId: 'team-a' })),
      )
      .execute()

    const rows = await listCurrentTeamMemberships(orgId, '2026-12-09T00:00:00Z')

    expect(
      rows.map(({ id, login, displayName, role }) => ({
        id,
        login,
        displayName,
        role,
      })),
    ).toEqual([
      { id: 'm2', login: 'yuki', displayName: 'Yuki', role: 'leader' },
      { id: 'm3', login: 'Amy', displayName: 'Amy', role: 'member' },
      { id: 'm1', login: 'zoe', displayName: 'Zoe', role: 'member' },
      { id: 'm4', login: 'gone', displayName: 'gone', role: 'observer' },
    ])
  })
})
