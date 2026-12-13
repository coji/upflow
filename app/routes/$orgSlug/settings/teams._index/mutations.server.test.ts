import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest'
import { AppError } from '~/app/libs/app-error'
import type { TeamRole } from '~/app/libs/team-roles'
import { listTeams } from '~/app/services/team-queries.server'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  addTeam,
  addTeamMembership,
  changeTeamMembershipRole,
  deleteTeam,
  endTeamMembership,
  updateTeam,
} from './mutations.server'
import { listCurrentTeamMemberships } from './queries.server'

const testDir = path.join(tmpdir(), `teams-mutations-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
const testDbPath = path.join(testDir, 'data.db')
writeFileSync(testDbPath, '')

vi.stubEnv('UPFLOW_DATA_DIR', path.dirname(testDbPath))

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `test-teams-${Date.now()}-${testCounter}`
  const dbPath = path.join(testDir, `tenant_${orgId}.db`)
  setupTenantSchema(dbPath)
  return toOrgId(orgId)
}

afterAll(() => {
  vi.unstubAllEnvs()
})

describe('teams mutations', () => {
  let orgId: OrganizationId

  beforeEach(() => {
    orgId = createFreshOrg()
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  test('addTeam with a name already in use throws an AppError naming it', async () => {
    await addTeam({ organizationId: orgId, name: 'Platform', displayOrder: 0 })
    const error = await addTeam({
      organizationId: orgId,
      name: 'Platform',
      displayOrder: 1,
    }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({ field: 'name' })
    expect((error as AppError).localize({ locale: 'ja' })).toBe(
      '「Platform」という名前のチームはすでにあります',
    )
  })

  test('updateTeam to a name already in use throws an AppError', async () => {
    await addTeam({ organizationId: orgId, name: 'Platform', displayOrder: 0 })
    await addTeam({ organizationId: orgId, name: 'Mobile', displayOrder: 1 })
    const mobile = (await listTeams(orgId)).find((t) => t.name === 'Mobile')
    if (!mobile) throw new Error('team not found')
    await expect(
      updateTeam({
        organizationId: orgId,
        id: mobile.id,
        name: 'Platform',
        displayOrder: 1,
        personalLimit: 2,
      }),
    ).rejects.toMatchObject({ field: 'name' })
  })

  test('addTeam inserts a new team', async () => {
    await addTeam({ organizationId: orgId, name: 'Frontend', displayOrder: 1 })
    const teams = await listTeams(orgId)
    expect(teams).toHaveLength(1)
    expect(teams[0].name).toBe('Frontend')
    expect(teams[0].displayOrder).toBe(1)
  })

  test('addTeam without personalLimit stores the default of 2', async () => {
    await addTeam({ organizationId: orgId, name: 'Default', displayOrder: 0 })
    const teams = await listTeams(orgId)
    expect(teams[0].personalLimit).toBe(2)
  })

  test('addTeam generates a unique id', async () => {
    await addTeam({ organizationId: orgId, name: 'Team A', displayOrder: 0 })
    await addTeam({ organizationId: orgId, name: 'Team B', displayOrder: 1 })
    const teams = await listTeams(orgId)
    expect(teams).toHaveLength(2)
    expect(teams[0].id).not.toBe(teams[1].id)
  })

  test('addTeam rejects duplicate name', async () => {
    await addTeam({ organizationId: orgId, name: 'Backend', displayOrder: 0 })
    await expect(
      addTeam({ organizationId: orgId, name: 'Backend', displayOrder: 1 }),
    ).rejects.toThrow()
  })

  test('updateTeam changes name and displayOrder', async () => {
    await addTeam({ organizationId: orgId, name: 'Old Name', displayOrder: 0 })
    const teams = await listTeams(orgId)
    const teamId = teams[0].id

    await updateTeam({
      organizationId: orgId,
      id: teamId,
      name: 'New Name',
      displayOrder: 5,
      personalLimit: 3,
    })

    const updated = await listTeams(orgId)
    expect(updated[0].name).toBe('New Name')
    expect(updated[0].displayOrder).toBe(5)
    expect(updated[0].personalLimit).toBe(3)
  })

  test('deleteTeam removes the team', async () => {
    await addTeam({
      organizationId: orgId,
      name: 'To Delete',
      displayOrder: 0,
    })
    const teams = await listTeams(orgId)
    expect(teams).toHaveLength(1)

    await deleteTeam(orgId, teams[0].id)

    const remaining = await listTeams(orgId)
    expect(remaining).toHaveLength(0)
  })

  test('listTeams returns teams ordered by displayOrder then name', async () => {
    await addTeam({ organizationId: orgId, name: 'Zebra', displayOrder: 1 })
    await addTeam({ organizationId: orgId, name: 'Alpha', displayOrder: 1 })
    await addTeam({ organizationId: orgId, name: 'First', displayOrder: 0 })

    const teams = await listTeams(orgId)
    expect(teams.map((t) => t.name)).toEqual(['First', 'Alpha', 'Zebra'])
  })
})

describe('team membership mutations', () => {
  let orgId: OrganizationId
  let teamA: string
  let teamB: string

  const NOW = '2026-12-09T03:00:00Z'
  const TODAY_JST = '2026-12-08T15:00:00Z'

  const membershipRows = (login: string) =>
    getTenantDb(orgId)
      .selectFrom('teamMemberships')
      .select(['teamId', 'login', 'role', 'effectiveFrom', 'effectiveTo'])
      .where('login', '=', login)
      .orderBy('effectiveFrom')
      .execute()

  const current = async (teamId: string, now = NOW) =>
    (await listCurrentTeamMemberships(orgId, now))
      .filter((row) => row.teamId === teamId)
      .map(({ login, displayName, role }) => ({ login, displayName, role }))

  const add = (
    teamId: string,
    login: string,
    role: TeamRole = 'member',
    effectiveFrom = TODAY_JST,
  ) =>
    addTeamMembership({
      organizationId: orgId,
      teamId,
      login,
      role,
      effectiveFrom,
      now: NOW,
    })

  beforeEach(async () => {
    orgId = createFreshOrg()
    await addTeam({ organizationId: orgId, name: 'Team A', displayOrder: 0 })
    await addTeam({ organizationId: orgId, name: 'Team B', displayOrder: 1 })
    ;[teamA, teamB] = (await listTeams(orgId)).map((t) => t.id)
    await getTenantDb(orgId)
      .insertInto('companyGithubUsers')
      .values([
        {
          login: 'alice',
          displayName: 'Alice',
          type: 'User',
          isActive: 1,
          updatedAt: NOW,
        },
        {
          login: 'bob',
          displayName: 'Bob',
          type: null,
          isActive: 0,
          updatedAt: NOW,
        },
        {
          login: 'deploy-bot',
          displayName: 'Deploy',
          type: 'Bot',
          isActive: 0,
          updatedAt: NOW,
        },
      ])
      .execute()
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  test('addTeamMembership adds the person with the role from the start date', async () => {
    await add(teamA, 'alice', 'leader')

    expect(await current(teamA)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'leader' },
    ])
    expect(await membershipRows('alice')).toEqual([
      {
        teamId: teamA,
        login: 'alice',
        role: 'leader',
        effectiveFrom: TODAY_JST,
        effectiveTo: null,
      },
    ])
  })

  test('addTeamMembership rejects a person already in the team', async () => {
    await add(teamA, 'alice')

    await expect(add(teamA, 'alice', 'observer')).rejects.toThrow(AppError)
    await expect(
      add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z'),
    ).rejects.toThrow(AppError)
    expect(await membershipRows('alice')).toHaveLength(1)
  })

  test('addTeamMembership allows the same person in another team', async () => {
    await add(teamA, 'alice', 'leader')
    await add(teamB, 'alice', 'member')

    expect(await current(teamA)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'leader' },
    ])
    expect(await current(teamB)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'member' },
    ])
  })

  test('addTeamMembership allows rejoining from the day the previous membership ended', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    await endTeamMembership({
      organizationId: orgId,
      membershipId: row.id,
      effectiveTo: '2026-12-01T15:00:00Z',
      now: NOW,
    })

    await expect(
      add(teamA, 'alice', 'member', '2026-11-30T15:00:00Z'),
    ).rejects.toThrow(AppError)
    await add(teamA, 'alice', 'leader', '2026-12-01T15:00:00Z')

    expect(await current(teamA)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'leader' },
    ])
  })

  test('addTeamMembership rejects a start date in the future', async () => {
    await expect(
      add(teamA, 'alice', 'member', '2026-12-09T15:00:00Z'),
    ).rejects.toThrow(AppError)
    expect(await membershipRows('alice')).toEqual([])
  })

  test('addTeamMembership rejects bots and logins not in the GitHub users list', async () => {
    await expect(add(teamA, 'deploy-bot')).rejects.toThrow(AppError)
    await expect(add(teamA, 'stranger')).rejects.toThrow(AppError)
    expect(await current(teamA)).toEqual([])
  })

  test('addTeamMembership accepts a user who has no type and cannot log in', async () => {
    await add(teamA, 'bob')

    expect(await current(teamA)).toEqual([
      { login: 'bob', displayName: 'Bob', role: 'member' },
    ])
  })

  test('changeTeamMembershipRole ends the current row now and starts a new one', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)

    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'observer',
      now: NOW,
      correctableFrom: TODAY_JST,
    })

    expect(await membershipRows('alice')).toEqual([
      {
        teamId: teamA,
        login: 'alice',
        role: 'member',
        effectiveFrom: '2026-11-01T15:00:00Z',
        effectiveTo: NOW,
      },
      {
        teamId: teamA,
        login: 'alice',
        role: 'observer',
        effectiveFrom: NOW,
        effectiveTo: null,
      },
    ])
    expect(await current(teamA)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'observer' },
    ])
    expect(await current(teamA, '2026-12-05T00:00:00Z')).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'member' },
    ])
  })

  test('changeTeamMembershipRole keeps a scheduled end', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    await endTeamMembership({
      organizationId: orgId,
      membershipId: row.id,
      effectiveTo: '2026-12-31T15:00:00Z',
      now: NOW,
    })

    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'leader',
      now: NOW,
      correctableFrom: TODAY_JST,
    })

    expect((await membershipRows('alice')).at(-1)).toEqual({
      teamId: teamA,
      login: 'alice',
      role: 'leader',
      effectiveFrom: NOW,
      effectiveTo: '2026-12-31T15:00:00Z',
    })
  })

  test('changeTeamMembershipRole to the same role changes nothing', async () => {
    await add(teamA, 'alice', 'leader')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)

    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'leader',
      now: NOW,
      correctableFrom: TODAY_JST,
    })

    expect(await membershipRows('alice')).toHaveLength(1)
  })

  test('endTeamMembership sets the end and keeps the row', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)

    await endTeamMembership({
      organizationId: orgId,
      membershipId: row.id,
      effectiveTo: TODAY_JST,
      now: NOW,
    })

    expect(await current(teamA)).toEqual([])
    expect(await membershipRows('alice')).toEqual([
      {
        teamId: teamA,
        login: 'alice',
        role: 'member',
        effectiveFrom: '2026-11-01T15:00:00Z',
        effectiveTo: TODAY_JST,
      },
    ])
  })

  test('endTeamMembership rejects an end before the person joined', async () => {
    await add(teamA, 'alice', 'member', TODAY_JST)
    const [row] = await listCurrentTeamMemberships(orgId, NOW)

    await expect(
      endTeamMembership({
        organizationId: orgId,
        membershipId: row.id,
        effectiveTo: '2026-12-01T15:00:00Z',
        now: NOW,
      }),
    ).rejects.toThrow(AppError)
    expect(await membershipRows('alice')).toEqual([
      expect.objectContaining({ effectiveFrom: TODAY_JST, effectiveTo: null }),
    ])
  })

  test('endTeamMembership on the start date leaves an empty period, so the person can be added again', async () => {
    await add(teamA, 'alice', 'member', TODAY_JST)
    const [row] = await listCurrentTeamMemberships(orgId, NOW)

    await endTeamMembership({
      organizationId: orgId,
      membershipId: row.id,
      effectiveTo: TODAY_JST,
      now: NOW,
    })

    expect(await current(teamA)).toEqual([])
    await add(teamA, 'alice', 'leader', TODAY_JST)
    expect(await current(teamA)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'leader' },
    ])
  })

  test('endTeamMembership before the last role change ends the earlier row there', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'leader',
      now: '2026-12-01T03:00:00Z',
      correctableFrom: '2026-11-30T15:00:00Z',
    })
    const [leaderRow] = await listCurrentTeamMemberships(orgId, NOW)

    await endTeamMembership({
      organizationId: orgId,
      membershipId: leaderRow.id,
      effectiveTo: '2026-11-20T15:00:00Z',
      now: NOW,
    })

    expect(await membershipRows('alice')).toEqual([
      expect.objectContaining({
        role: 'member',
        effectiveFrom: '2026-11-01T15:00:00Z',
        effectiveTo: '2026-11-20T15:00:00Z',
      }),
      expect.objectContaining({
        role: 'leader',
        effectiveFrom: '2026-12-01T03:00:00Z',
        effectiveTo: '2026-12-01T03:00:00Z',
      }),
    ])
    expect(await current(teamA, '2026-11-10T00:00:00Z')).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'member' },
    ])
    expect(await current(teamA, '2026-11-25T00:00:00Z')).toEqual([])
  })

  test('changeTeamMembershipRole corrects a row that started today in place', async () => {
    await add(teamA, 'alice', 'member', TODAY_JST)
    const [row] = await listCurrentTeamMemberships(orgId, NOW)

    const changed = await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'leader',
      now: NOW,
      correctableFrom: TODAY_JST,
    })

    expect(changed).toEqual({
      displayName: 'Alice',
      from: 'member',
      to: 'leader',
    })
    expect(await membershipRows('alice')).toEqual([
      expect.objectContaining({
        role: 'leader',
        effectiveFrom: TODAY_JST,
        effectiveTo: null,
      }),
    ])
  })

  test('changeTeamMembershipRole back on the same day joins the rows again', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'observer',
      now: NOW,
      correctableFrom: TODAY_JST,
    })
    const [slipped] = await listCurrentTeamMemberships(orgId, NOW)

    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: slipped.id,
      role: 'member',
      now: '2026-12-09T03:05:00Z',
      correctableFrom: TODAY_JST,
    })

    expect(await membershipRows('alice')).toEqual([
      {
        teamId: teamA,
        login: 'alice',
        role: 'member',
        effectiveFrom: '2026-11-01T15:00:00Z',
        effectiveTo: null,
      },
    ])
  })

  test('listCurrentTeamMemberships keeps the join date after a role change', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    await changeTeamMembershipRole({
      organizationId: orgId,
      membershipId: row.id,
      role: 'leader',
      now: NOW,
      correctableFrom: TODAY_JST,
    })

    const [after] = await listCurrentTeamMemberships(orgId, NOW)
    expect(after).toMatchObject({
      role: 'leader',
      effectiveFrom: NOW,
      memberSince: '2026-11-01T15:00:00Z',
    })
  })

  test('role changes and removal reject a membership that has ended', async () => {
    await add(teamA, 'alice', 'member', '2026-11-01T15:00:00Z')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    await endTeamMembership({
      organizationId: orgId,
      membershipId: row.id,
      effectiveTo: TODAY_JST,
      now: NOW,
    })

    await expect(
      changeTeamMembershipRole({
        organizationId: orgId,
        membershipId: row.id,
        role: 'leader',
        now: NOW,
        correctableFrom: TODAY_JST,
      }),
    ).rejects.toThrow(AppError)
    await expect(
      endTeamMembership({
        organizationId: orgId,
        membershipId: row.id,
        effectiveTo: '2026-12-20T15:00:00Z',
        now: NOW,
      }),
    ).rejects.toThrow(AppError)
    expect(await membershipRows('alice')).toEqual([
      expect.objectContaining({ role: 'member', effectiveTo: TODAY_JST }),
    ])
  })

  test("ids from another organization's tenant are not found", async () => {
    await add(teamA, 'alice', 'member')
    const [row] = await listCurrentTeamMemberships(orgId, NOW)
    const otherOrg = createFreshOrg()
    await addTeam({ organizationId: otherOrg, name: 'Other', displayOrder: 0 })
    await getTenantDb(otherOrg)
      .insertInto('companyGithubUsers')
      .values({
        login: 'alice',
        displayName: 'Alice',
        isActive: 1,
        updatedAt: NOW,
      })
      .execute()

    try {
      await expect(
        addTeamMembership({
          organizationId: otherOrg,
          teamId: teamA,
          login: 'alice',
          role: 'member',
          effectiveFrom: TODAY_JST,
          now: NOW,
        }),
      ).rejects.toThrow(AppError)
      await expect(
        changeTeamMembershipRole({
          organizationId: otherOrg,
          membershipId: row.id,
          role: 'leader',
          now: NOW,
          correctableFrom: TODAY_JST,
        }),
      ).rejects.toThrow(AppError)
      await expect(
        endTeamMembership({
          organizationId: otherOrg,
          membershipId: row.id,
          effectiveTo: TODAY_JST,
          now: NOW,
        }),
      ).rejects.toThrow(AppError)
    } finally {
      await closeTenantDb(otherOrg)
    }

    expect(await current(teamA)).toEqual([
      { login: 'alice', displayName: 'Alice', role: 'member' },
    ])
  })
})
