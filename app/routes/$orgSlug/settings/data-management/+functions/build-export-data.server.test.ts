import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import { iterateExportRows } from './build-export-data.server'

const testDir = path.join(tmpdir(), `export-data-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
let orgId: OrganizationId

beforeEach(async () => {
  testCounter++
  orgId = toOrgId(`test-export-${Date.now()}-${testCounter}`)
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('teams')
    .values([
      { id: 'team-a', name: 'Team A', displayOrder: 1 },
      { id: 'team-b', name: 'Team B', displayOrder: 0 },
    ])
    .execute()
  await tenantDb
    .insertInto('repositories')
    .values(
      [
        { id: 'repo-a', teamId: 'team-a' },
        { id: 'repo-b', teamId: 'team-b' },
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
async function addPr(repositoryId: string, author: string) {
  prNumber++
  await getTenantDb(orgId)
    .insertInto('pullRequests')
    .values({
      repo: repositoryId,
      number: prNumber,
      sourceBranch: 'feature',
      targetBranch: 'main',
      state: 'merged',
      author,
      title: `PR ${prNumber}`,
      url: `https://github.com/acme/${repositoryId}/pull/${prNumber}`,
      pullRequestCreatedAt: new Date(Date.UTC(2026, 0, 1) + prNumber * 60_000)
        .toISOString()
        .replace('.000Z', 'Z'),
      repositoryId,
    })
    .execute()
  return prNumber
}

async function addMembership(teamId: string, login: string) {
  await getTenantDb(orgId)
    .insertInto('teamMemberships')
    .values({ id: crypto.randomUUID(), teamId, login, role: 'member' })
    .execute()
}

function teamsByPr(includeRaw = false) {
  return Object.fromEntries(
    [...iterateExportRows(orgId, { includeRaw })].map((row) => [
      row.number,
      { team_name: row.team_name, team_source: row.team_source },
    ]),
  )
}

describe('iterateExportRows team columns', () => {
  test("without memberships, the team is the repository's", async () => {
    const onA = await addPr('repo-a', 'alice')
    const onB = await addPr('repo-b', 'alice')

    expect(teamsByPr()).toEqual({
      [onA]: { team_name: 'Team A', team_source: 'repository' },
      [onB]: { team_name: 'Team B', team_source: 'repository' },
    })
  })

  test("a member's PR on another team's repository has the member's team", async () => {
    await addMembership('team-a', 'alice')
    const pr = await addPr('repo-b', 'alice')

    expect(teamsByPr()).toEqual({
      [pr]: { team_name: 'Team A', team_source: 'membership' },
    })
  })

  test('a member of two teams has both names in display order', async () => {
    await addMembership('team-a', 'erin')
    await addMembership('team-b', 'erin')
    const pr = await addPr('repo-a', 'erin')

    expect(teamsByPr()).toEqual({
      [pr]: { team_name: 'Team B, Team A', team_source: 'membership' },
    })
  })

  test("an unlisted author falls back to the repository's team", async () => {
    await addMembership('team-a', 'alice')
    const pr = await addPr('repo-b', 'carol')

    expect(teamsByPr(true)).toEqual({
      [pr]: { team_name: 'Team B', team_source: 'repository' },
    })
  })
})

describe('iterateExportRows', () => {
  test('returns the snake_case columns with author and reviewer details', async () => {
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('companyGithubUsers')
      .values([
        {
          login: 'alice',
          displayName: 'Alice',
          isActive: 1,
          updatedAt: '2026-01-01T00:00:00Z',
        },
        {
          login: 'review-bot',
          displayName: 'Review Bot',
          type: 'Bot',
          isActive: 0,
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ])
      .execute()
    const pr = await addPr('repo-a', 'Alice')
    await tenantDb
      .insertInto('pullRequestReviewers')
      .values({
        pullRequestNumber: pr,
        repositoryId: 'repo-a',
        reviewer: 'review-bot',
        requestedAt: '2026-12-02T00:00:00Z',
      })
      .execute()
    await tenantDb
      .insertInto('pullRequestReviews')
      .values({
        id: 'review-1',
        pullRequestNumber: pr,
        repositoryId: 'repo-a',
        reviewer: 'review-bot',
        state: 'APPROVED',
        submittedAt: '2026-12-03T00:00:00Z',
        url: 'https://github.com/acme/repo-a/pull/1#review-1',
      })
      .execute()
    await tenantDb
      .insertInto('githubRawData')
      .values({
        repositoryId: 'repo-a',
        pullRequestNumber: pr,
        pullRequest: '{}',
        commits: '[]',
        reviews: '[]',
        discussions: '[]',
      })
      .execute()

    const [row] = [...iterateExportRows(orgId, { includeRaw: true })]

    expect(row).toMatchObject({
      repo: 'acme/repo-a',
      number: pr,
      author: 'Alice',
      source_branch: 'feature',
      pull_request_created_at: expect.any(String),
      author_display_name: 'Alice',
      author_is_active: 1,
      author_is_bot: 0,
      team_name: 'Team A',
      team_source: 'repository',
      raw_pull_request: '{}',
      raw_timeline_items: null,
    })
    expect(JSON.parse(row.reviewers)).toEqual([
      {
        login: 'review-bot',
        display_name: 'Review Bot',
        is_bot: 1,
        requested_at: '2026-12-02T00:00:00Z',
        reviewed_at: '2026-12-03T00:00:00Z',
        state: 'APPROVED',
      },
    ])
    expect(Object.keys(row).filter((key) => /[A-Z]/.test(key))).toEqual([])
  })

  test('orders rows by PR creation, newest first', async () => {
    const older = await addPr('repo-a', 'alice')
    const newer = await addPr('repo-a', 'alice')

    expect([...iterateExportRows(orgId)].map((row) => row.number)).toEqual([
      newer,
      older,
    ])
  })
})
