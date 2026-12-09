import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { jsonArrayFrom } from 'kysely/helpers/sqlite'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import type { TeamMemberships } from '~/app/services/tenant-type'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  prInTeam,
  prTeamNames,
  prTeamSource,
  type TeamScopeAt,
} from './team-scope.server'

const testDir = path.join(tmpdir(), `team-scope-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `test-team-scope-${Date.now()}-${testCounter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

const TEAM_A = 'team-a'
const TEAM_B = 'team-b'
const REPO_A = 'repo-a'
const REPO_B = 'repo-b'
const REPO_UNASSIGNED = 'repo-unassigned'

let orgId: OrganizationId

beforeEach(async () => {
  orgId = createFreshOrg()
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('teams')
    .values([
      { id: TEAM_A, name: 'Team A' },
      { id: TEAM_B, name: 'Team B' },
    ])
    .execute()
  await tenantDb
    .insertInto('repositories')
    .values(
      [
        { id: REPO_A, teamId: TEAM_A },
        { id: REPO_B, teamId: TEAM_B },
        { id: REPO_UNASSIGNED, teamId: null },
      ].map(({ id, teamId }) => ({
        id,
        teamId,
        integrationId: 'integration-1',
        provider: 'github' as const,
        owner: 'acme',
        repo: id,
        updatedAt: '2026-01-01T00:00:00Z',
      })),
    )
    .execute()
})

afterEach(async () => {
  await closeTenantDb(orgId)
})

let prNumber = 0
async function addPr(
  repositoryId: string,
  author: string,
  createdAt = '2026-12-05T00:00:00Z',
): Promise<number> {
  prNumber++
  await getTenantDb(orgId)
    .insertInto('pullRequests')
    .values({
      repo: repositoryId,
      number: prNumber,
      sourceBranch: 'feature',
      targetBranch: 'main',
      state: 'open',
      author,
      title: `PR ${prNumber}`,
      url: `https://github.com/acme/${repositoryId}/pull/${prNumber}`,
      pullRequestCreatedAt: createdAt,
      repositoryId,
    })
    .execute()
  return prNumber
}

async function addMembership(
  teamId: string,
  login: string,
  role: TeamMemberships['role'],
  period: { effectiveFrom?: string; effectiveTo?: string } = {},
) {
  await getTenantDb(orgId)
    .insertInto('teamMemberships')
    .values({
      id: crypto.randomUUID(),
      teamId,
      login,
      role,
      effectiveFrom: period.effectiveFrom ?? null,
      effectiveTo: period.effectiveTo ?? null,
    })
    .execute()
}

async function prsInTeam(
  teamId: string | null,
  at: TeamScopeAt = 'prCreatedAt',
): Promise<number[]> {
  const rows = await getTenantDb(orgId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .where(prInTeam(teamId, at))
    .select('pullRequests.number')
    .execute()
  return rows.map((r) => r.number).sort((a, b) => a - b)
}

async function prsOnTeamRepositories(teamId: string): Promise<number[]> {
  const rows = await getTenantDb(orgId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .where('repositories.teamId', '=', teamId)
    .select('pullRequests.number')
    .execute()
  return rows.map((r) => r.number).sort((a, b) => a - b)
}

describe('prInTeam', () => {
  test('without memberships, selects exactly the PRs on the team repositories', async () => {
    const all = [
      await addPr(REPO_A, 'alice'),
      await addPr(REPO_A, 'bob'),
      await addPr(REPO_B, 'alice'),
      await addPr(REPO_B, 'carol'),
      await addPr(REPO_UNASSIGNED, 'bob'),
    ]

    for (const teamId of [TEAM_A, TEAM_B]) {
      const expected = await prsOnTeamRepositories(teamId)
      expect(expected.length).toBeGreaterThan(0)
      expect(await prsInTeam(teamId)).toEqual(expected)
      expect(await prsInTeam(teamId, { now: '2026-12-09T00:00:00Z' })).toEqual(
        expected,
      )
    }
    expect(await prsInTeam(null)).toEqual(all)
  })

  test("a member's PR on another team's repository goes to the member's team", async () => {
    await addMembership(TEAM_A, 'alice', 'member')
    const pr = await addPr(REPO_B, 'alice')

    expect(await prsInTeam(TEAM_A)).toEqual([pr])
    expect(await prsInTeam(TEAM_B)).toEqual([])
  })

  test("an author with no membership falls back to the repository's team", async () => {
    await addMembership(TEAM_A, 'alice', 'leader')
    const memberPr = await addPr(REPO_B, 'alice')
    const unlistedPr = await addPr(REPO_B, 'carol')
    const unassignedPr = await addPr(REPO_UNASSIGNED, 'carol')

    expect(await prsInTeam(TEAM_A)).toEqual([memberPr])
    expect(await prsInTeam(TEAM_B)).toEqual([unlistedPr])
    expect(await prsInTeam(null)).toContain(unassignedPr)
  })

  test('an observer membership does not move the PR', async () => {
    await addMembership(TEAM_A, 'dave', 'observer')
    const pr = await addPr(REPO_B, 'dave')

    expect(await prsInTeam(TEAM_A)).toEqual([])
    expect(await prsInTeam(TEAM_B)).toEqual([pr])
  })

  test('a member of two teams has the PR counted in both', async () => {
    await addMembership(TEAM_A, 'erin', 'member')
    await addMembership(TEAM_B, 'erin', 'leader')
    await addMembership(TEAM_A, 'frank', 'leader')
    await addMembership(TEAM_B, 'frank', 'observer')
    const erinPr = await addPr(REPO_UNASSIGNED, 'erin')
    const frankPr = await addPr(REPO_B, 'frank')

    expect(await prsInTeam(TEAM_A)).toEqual([erinPr, frankPr])
    expect(await prsInTeam(TEAM_B)).toEqual([erinPr])
  })

  test('a PR created before the membership starts stays on its repository team', async () => {
    await addMembership(TEAM_A, 'grace', 'member', {
      effectiveFrom: '2026-12-01T00:00:00Z',
    })
    const before = await addPr(REPO_B, 'grace', '2026-11-30T23:59:59Z')
    const atStart = await addPr(REPO_B, 'grace', '2026-12-01T00:00:00Z')

    expect(await prsInTeam(TEAM_A)).toEqual([atStart])
    expect(await prsInTeam(TEAM_B)).toEqual([before])
  })

  test('a PR created after the membership ended falls back to its repository team', async () => {
    await addMembership(TEAM_A, 'heidi', 'member', {
      effectiveFrom: '2026-10-01T00:00:00Z',
      effectiveTo: '2026-12-01T00:00:00Z',
    })
    const during = await addPr(REPO_B, 'heidi', '2026-11-30T23:59:59Z')
    const atEnd = await addPr(REPO_B, 'heidi', '2026-12-01T00:00:00Z')

    expect(await prsInTeam(TEAM_A)).toEqual([during])
    expect(await prsInTeam(TEAM_B)).toEqual([atEnd])
  })

  test('a transfer moves only the PRs created after it', async () => {
    await addMembership(TEAM_A, 'ivan', 'member', {
      effectiveTo: '2026-12-01T00:00:00Z',
    })
    await addMembership(TEAM_B, 'ivan', 'member', {
      effectiveFrom: '2026-12-01T00:00:00Z',
    })
    const beforeTransfer = await addPr(REPO_A, 'ivan', '2026-11-20T00:00:00Z')
    const afterTransfer = await addPr(REPO_A, 'ivan', '2026-12-02T00:00:00Z')

    expect(await prsInTeam(TEAM_A)).toEqual([beforeTransfer])
    expect(await prsInTeam(TEAM_B)).toEqual([afterTransfer])
  })

  test("matches the author's login case-insensitively", async () => {
    await addMembership(TEAM_A, 'Judy', 'member')
    await addMembership(TEAM_A, 'mallory', 'member')
    const lowerAuthor = await addPr(REPO_B, 'judy')
    const upperAuthor = await addPr(REPO_B, 'MALLORY')

    expect(await prsInTeam(TEAM_A)).toEqual([lowerAuthor, upperAuthor])
    expect(await prsInTeam(TEAM_B)).toEqual([])
  })

  test('takes a team id column to list every team a PR belongs to', async () => {
    await addMembership(TEAM_A, 'erin', 'member')
    await addMembership(TEAM_B, 'erin', 'leader')
    await addMembership(TEAM_A, 'dave', 'observer')
    const twoTeams = await addPr(REPO_UNASSIGNED, 'erin')
    const repoTeam = await addPr(REPO_B, 'dave')
    const noTeam = await addPr(REPO_UNASSIGNED, 'carol')

    const rows = await getTenantDb(orgId)
      .selectFrom('pullRequests')
      .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
      .select((eb) => [
        'pullRequests.number',
        jsonArrayFrom(
          eb
            .selectFrom('teams')
            .select('teams.id')
            .where((teb) => prInTeam(teb.ref('teams.id'), 'prCreatedAt')(teb))
            .orderBy('teams.id'),
        ).as('teams'),
      ])
      .orderBy('pullRequests.number')
      .execute()

    expect(rows.map((r) => [r.number, r.teams.map((t) => t.id)])).toEqual([
      [twoTeams, [TEAM_A, TEAM_B]],
      [repoTeam, [TEAM_B]],
      [noTeam, []],
    ])
  })

  test('{ now } reads the membership at that moment, not at PR creation', async () => {
    await addMembership(TEAM_A, 'niaj', 'member', {
      effectiveFrom: '2026-12-01T00:00:00Z',
    })
    const pr = await addPr(REPO_B, 'niaj', '2026-11-20T00:00:00Z')

    expect(await prsInTeam(TEAM_A)).toEqual([])
    expect(await prsInTeam(TEAM_A, { now: '2026-12-09T00:00:00Z' })).toEqual([
      pr,
    ])
    expect(await prsInTeam(TEAM_B, { now: '2026-12-09T00:00:00Z' })).toEqual([])
    expect(await prsInTeam(TEAM_B, { now: '2026-11-25T00:00:00Z' })).toEqual([
      pr,
    ])
  })
})

async function teamsOfPrs(at: TeamScopeAt = 'prCreatedAt') {
  return await getTenantDb(orgId)
    .selectFrom('pullRequests')
    .innerJoin('repositories', 'pullRequests.repositoryId', 'repositories.id')
    .select((eb) => [
      'pullRequests.number',
      prTeamNames(at)(eb).as('teamNames'),
      prTeamSource(at)(eb).as('teamSource'),
    ])
    .orderBy('pullRequests.number')
    .execute()
}

describe('prTeamNames and prTeamSource', () => {
  test('agree with prInTeam on every PR, at creation and now', async () => {
    await addMembership(TEAM_A, 'alice', 'member')
    await addMembership(TEAM_A, 'dave', 'observer')
    await addMembership(TEAM_A, 'erin', 'member')
    await addMembership(TEAM_B, 'erin', 'leader')
    await addMembership(TEAM_A, 'grace', 'member', {
      effectiveFrom: '2026-12-01T00:00:00Z',
    })
    await addMembership(TEAM_A, 'ivan', 'member', {
      effectiveTo: '2026-12-01T00:00:00Z',
    })
    await addMembership(TEAM_B, 'ivan', 'member', {
      effectiveFrom: '2026-12-01T00:00:00Z',
    })
    for (const repo of [REPO_A, REPO_B, REPO_UNASSIGNED]) {
      for (const author of ['alice', 'carol', 'dave', 'erin', 'ivan']) {
        await addPr(repo, author)
      }
      await addPr(repo, 'grace', '2026-11-30T00:00:00Z')
      await addPr(repo, 'ivan', '2026-11-20T00:00:00Z')
    }

    const teamName: Record<string, string> = {
      [TEAM_A]: 'Team A',
      [TEAM_B]: 'Team B',
    }
    for (const at of [
      'prCreatedAt',
      { now: '2026-11-25T00:00:00Z' },
    ] satisfies TeamScopeAt[]) {
      const expected = new Map<number, string[]>()
      for (const teamId of [TEAM_A, TEAM_B]) {
        for (const pr of await prsInTeam(teamId, at)) {
          expected.set(pr, [...(expected.get(pr) ?? []), teamName[teamId]])
        }
      }
      for (const row of await teamsOfPrs(at)) {
        const names = expected.get(row.number)
        expect(row.teamNames, `PR ${row.number}`).toBe(
          names ? names.join(', ') : null,
        )
        expect(row.teamSource === null, `PR ${row.number}`).toBe(!names)
      }
    }
  })

  test('report the source of the teams', async () => {
    await addMembership(TEAM_A, 'alice', 'member')
    await addMembership(TEAM_A, 'dave', 'observer')
    const member = await addPr(REPO_B, 'alice')
    const observer = await addPr(REPO_B, 'dave')
    const unlistedOnUnassigned = await addPr(REPO_UNASSIGNED, 'carol')

    expect(await teamsOfPrs()).toEqual([
      { number: member, teamNames: 'Team A', teamSource: 'membership' },
      { number: observer, teamNames: 'Team B', teamSource: 'repository' },
      { number: unlistedOnUnassigned, teamNames: null, teamSource: null },
    ])
  })

  test('list several teams in display order, then by name', async () => {
    await getTenantDb(orgId)
      .insertInto('teams')
      .values([
        { id: 'team-c', name: 'Team C', displayOrder: 0 },
        { id: 'team-0', name: 'Zero', displayOrder: 0 },
      ])
      .execute()
    await getTenantDb(orgId)
      .updateTable('teams')
      .set({ displayOrder: 1 })
      .where('id', 'in', [TEAM_A, TEAM_B])
      .execute()
    for (const teamId of [TEAM_B, 'team-0', TEAM_A, 'team-c']) {
      await addMembership(teamId, 'erin', 'member')
    }
    const pr = await addPr(REPO_A, 'erin')

    expect(await teamsOfPrs()).toEqual([
      {
        number: pr,
        teamNames: 'Team C, Zero, Team A, Team B',
        teamSource: 'membership',
      },
    ])
  })
})
