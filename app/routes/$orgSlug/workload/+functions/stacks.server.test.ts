import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import type { HiddenPrReason, HiddenPrSummary } from '~/app/libs/hidden-prs'
import { toHiddenPrSummary } from '~/app/services/pr-title-filter/filter-state.server'
import type { HiddenPrBreakdownInput } from '~/app/services/pr-query/conditions.server'
import {
  countOpenPullRequests,
  getOpenPullRequests,
  getPendingReviewAssignments,
  getTeamPeople,
} from './stacks.server'

const testDir = path.join(tmpdir(), `stacks-server-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `test-stacks-${Date.now()}-${testCounter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

const NOW = '2026-03-11T00:00:00Z'

describe('Review Stacks PR type filter', () => {
  let orgId: OrganizationId

  beforeEach(async () => {
    orgId = createFreshOrg()
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('repositories')
      .values({
        id: 'repo-1',
        integrationId: 'integration-1',
        provider: 'github',
        owner: 'acme',
        repo: 'widget',
        updatedAt: '2026-03-01T00:00:00Z',
      })
      .execute()
    const prs = [
      { number: 1, sourceBranch: 'feature/a', prType: 'normal', isDraft: 0 },
      {
        number: 2,
        sourceBranch: 'release/2026-03-10',
        prType: 'release',
        isDraft: 0,
      },
      { number: 3, sourceBranch: 'feature/b', prType: null, isDraft: 1 },
      {
        number: 4,
        sourceBranch: 'release/2026-03-11',
        prType: 'release',
        isDraft: 1,
      },
    ]
    for (const pr of prs) {
      await tenantDb
        .insertInto('pullRequests')
        .values({
          repo: 'widget',
          number: pr.number,
          sourceBranch: pr.sourceBranch,
          targetBranch: 'main',
          state: 'open',
          author: 'alice',
          title: `PR ${pr.number}`,
          url: `https://github.com/acme/widget/pull/${pr.number}`,
          pullRequestCreatedAt: '2026-03-10T00:00:00Z',
          repositoryId: 'repo-1',
          prType: pr.prType,
          isDraft: pr.isDraft,
        })
        .execute()
      await tenantDb
        .insertInto('pullRequestReviewers')
        .values({
          repositoryId: 'repo-1',
          pullRequestNumber: pr.number,
          reviewer: 'bob',
          requestedAt: '2026-03-10T01:00:00Z',
        })
        .execute()
    }
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  const summarize = async (
    input: Partial<HiddenPrBreakdownInput> = {},
  ): Promise<HiddenPrSummary> => {
    const breakdown: HiddenPrBreakdownInput = {
      prTypes: ['normal'],
      typesApplicable: true,
      enabledPatterns: [],
      filterActive: false,
      hideDrafts: false,
      ...input,
    }
    return toHiddenPrSummary(
      await countOpenPullRequests(orgId, null, NOW, breakdown),
      breakdown,
    )
  }
  const countOf = (summary: HiddenPrSummary, reason: HiddenPrReason) =>
    summary.reasons.find((r) => r.reason === reason)

  test('excludes release PRs by default', async () => {
    const open = await getOpenPullRequests(orgId, null, NOW)
    expect(open.map((pr) => pr.number).sort()).toEqual([1, 3])

    const pending = await getPendingReviewAssignments(orgId, null, NOW)
    expect(pending.map((pr) => pr.number).sort()).toEqual([1, 3])
  })

  test('includes release PRs when requested', async () => {
    const open = await getOpenPullRequests(orgId, null, NOW, [], false, [
      'normal',
      'release',
    ])
    expect(open.map((pr) => pr.number).sort()).toEqual([1, 2, 3, 4])
  })

  test('counts each hidden PR under the first active reason only', async () => {
    const byDefault = await summarize()
    expect(countOf(byDefault, 'release')).toEqual({
      reason: 'release',
      active: true,
      count: 2,
    })
    expect(countOf(byDefault, 'draft')).toEqual({
      reason: 'draft',
      active: false,
      count: 1,
    })
    expect(byDefault.hiddenCount).toBe(2)

    const withDrafts = await summarize({ hideDrafts: true })
    expect(withDrafts.hiddenCount).toBe(3)

    const releaseShown = await summarize({
      prTypes: ['normal', 'release'],
      hideDrafts: true,
    })
    expect(countOf(releaseShown, 'release')?.active).toBe(false)
    expect(countOf(releaseShown, 'draft')?.count).toBe(2)
    expect(releaseShown.hiddenCount).toBe(2)
  })

  test('a branch pattern overlapping the release type is not double-counted', async () => {
    const patterns: HiddenPrBreakdownInput['enabledPatterns'] = [
      { target: 'branch', pattern: 'release/' },
    ]
    const both = await summarize({
      enabledPatterns: patterns,
      filterActive: true,
    })
    expect(countOf(both, 'filter')?.count).toBe(0)
    expect(both.hiddenCount).toBe(2)

    const filterOnly = await summarize({
      prTypes: ['normal', 'release'],
      enabledPatterns: patterns,
      filterActive: true,
    })
    expect(countOf(filterOnly, 'filter')?.count).toBe(2)
    expect(filterOnly.hiddenCount).toBe(2)
  })

  test('omits the filter row when no pattern is registered and the draft row when the page has no draft toggle', async () => {
    const summary = await summarize({ hideDrafts: undefined })
    expect(summary.reasons.map((r) => r.reason)).toEqual([
      'release',
      'template-merge',
      'dependency',
    ])
  })
})

describe('Review Stacks team scope', () => {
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
      .values({
        id: 'shared-repo',
        teamId: 'team-a',
        integrationId: 'integration-1',
        provider: 'github',
        owner: 'acme',
        repo: 'shared',
        updatedAt: '2026-03-01T00:00:00Z',
      })
      .execute()
    await tenantDb
      .insertInto('teamMemberships')
      .values([
        {
          id: 'm-1',
          teamId: 'team-b',
          login: 'alice',
          role: 'member',
          effectiveFrom: '2026-03-01T00:00:00Z',
        },
        {
          id: 'm-2',
          teamId: 'team-b',
          login: 'carol',
          role: 'member',
          effectiveFrom: '2026-04-01T00:00:00Z',
        },
      ])
      .execute()
    const authors = ['alice', 'bob', 'carol']
    for (const [index, author] of authors.entries()) {
      const number = index + 1
      await tenantDb
        .insertInto('pullRequests')
        .values({
          repo: 'shared',
          number,
          sourceBranch: `feature/${number}`,
          targetBranch: 'main',
          state: 'open',
          author,
          title: `PR ${number}`,
          url: `https://github.com/acme/shared/pull/${number}`,
          pullRequestCreatedAt: '2026-03-10T00:00:00Z',
          repositoryId: 'shared-repo',
        })
        .execute()
      await tenantDb
        .insertInto('pullRequestReviewers')
        .values({
          repositoryId: 'shared-repo',
          pullRequestNumber: number,
          reviewer: 'dave',
          requestedAt: '2026-03-10T01:00:00Z',
        })
        .execute()
    }
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  const numbers = (rows: { number: number }[]) =>
    rows.map((r) => r.number).sort((a, b) => a - b)

  test("splits a shared repository's PRs by the author's current team", async () => {
    expect(numbers(await getOpenPullRequests(orgId, 'team-a', NOW))).toEqual([
      2, 3,
    ])
    expect(numbers(await getOpenPullRequests(orgId, 'team-b', NOW))).toEqual([
      1,
    ])
    expect(numbers(await getOpenPullRequests(orgId, null, NOW))).toEqual([
      1, 2, 3,
    ])
  })

  const pendingTags = async (teamId: string | null) =>
    (await getPendingReviewAssignments(orgId, teamId, NOW))
      .map((r) => [r.number, r.prInSelectedTeam, r.prTeamNames])
      .sort(([a], [b]) => Number(a) - Number(b))

  test("returns review requests on every team's PRs, marking the selected team's and naming each PR's teams", async () => {
    expect(await pendingTags('team-b')).toEqual([
      [1, true, ['Team B']],
      [2, false, ['Team A']],
      [3, false, ['Team A']],
    ])
    expect(await pendingTags('team-a')).toEqual([
      [1, false, ['Team B']],
      [2, true, ['Team A']],
      [3, true, ['Team A']],
    ])
  })

  test('with no team selected every request is in scope and no team names are looked up', async () => {
    expect(await pendingTags(null)).toEqual([
      [1, true, []],
      [2, true, []],
      [3, true, []],
    ])
  })

  test('moves an open PR once its author joins a team, even if the PR is older', async () => {
    const later = '2026-04-02T00:00:00Z'
    expect(numbers(await getOpenPullRequests(orgId, 'team-a', later))).toEqual([
      2,
    ])
    expect(numbers(await getOpenPullRequests(orgId, 'team-b', later))).toEqual([
      1, 3,
    ])
  })

  test("the team's people are its active memberships at now, observers included", async () => {
    await getTenantDb(orgId)
      .insertInto('teamMemberships')
      .values([
        { id: 'm-3', teamId: 'team-b', login: 'olive', role: 'observer' },
        {
          id: 'm-4',
          teamId: 'team-b',
          login: 'erin',
          role: 'leader',
          effectiveTo: '2026-03-01T00:00:00Z',
        },
      ])
      .execute()
    const people = async (teamId: string | null, now = NOW) =>
      (await getTeamPeople(orgId, teamId, now))
        .map((p) => `${p.login}:${p.role}`)
        .sort()

    expect(await people('team-b')).toEqual(['alice:member', 'olive:observer'])
    expect(await people('team-b', '2026-04-02T00:00:00Z')).toEqual([
      'alice:member',
      'carol:member',
      'olive:observer',
    ])
    expect(await people('team-a')).toEqual([])
    expect(await people(null)).toEqual([])
  })
})

describe('Review Stacks pending review requests', () => {
  let orgId: OrganizationId

  beforeEach(async () => {
    orgId = createFreshOrg()
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('repositories')
      .values({
        id: 'repo-1',
        integrationId: 'integration-1',
        provider: 'github',
        owner: 'acme',
        repo: 'widget',
        updatedAt: '2026-03-01T00:00:00Z',
      })
      .execute()
    await tenantDb
      .insertInto('pullRequests')
      .values({
        repo: 'widget',
        number: 1,
        sourceBranch: 'feature/a',
        targetBranch: 'main',
        state: 'open',
        author: 'alice',
        title: 'PR 1',
        url: 'https://github.com/acme/widget/pull/1',
        pullRequestCreatedAt: '2026-03-08T00:00:00Z',
        repositoryId: 'repo-1',
      })
      .execute()
    await tenantDb
      .insertInto('pullRequestReviewers')
      .values([
        // asked, then approved: the request is answered
        {
          repositoryId: 'repo-1',
          pullRequestNumber: 1,
          reviewer: 'charlie',
          requestedAt: '2026-03-08T01:00:00Z',
        },
        // reviewed, then asked again: still owed
        {
          repositoryId: 'repo-1',
          pullRequestNumber: 1,
          reviewer: 'Dave',
          requestedAt: '2026-03-10T00:00:00Z',
        },
        // asked, and only a dismissed review since: still owed
        {
          repositoryId: 'repo-1',
          pullRequestNumber: 1,
          reviewer: 'erin',
          requestedAt: '2026-03-08T01:00:00Z',
        },
      ])
      .execute()
    await tenantDb
      .insertInto('pullRequestReviews')
      .values([
        {
          id: 'r-1',
          pullRequestNumber: 1,
          repositoryId: 'repo-1',
          reviewer: 'charlie',
          state: 'APPROVED',
          submittedAt: '2026-03-09T00:00:00Z',
          url: 'https://github.com/acme/widget/pull/1#r-1',
        },
        {
          id: 'r-2',
          pullRequestNumber: 1,
          repositoryId: 'repo-1',
          reviewer: 'dave',
          state: 'CHANGES_REQUESTED',
          submittedAt: '2026-03-09T00:00:00Z',
          url: 'https://github.com/acme/widget/pull/1#r-2',
        },
        {
          id: 'r-3',
          pullRequestNumber: 1,
          repositoryId: 'repo-1',
          reviewer: 'erin',
          state: 'DISMISSED',
          submittedAt: '2026-03-09T00:00:00Z',
          url: 'https://github.com/acme/widget/pull/1#r-3',
        },
      ])
      .execute()
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  test('a reviewer who reviewed after being asked no longer owes a review; a re-request does', async () => {
    const reviewers = (await getPendingReviewAssignments(orgId, null, NOW))
      .map((r) => r.reviewer)
      .sort()
    expect(reviewers).toEqual(['Dave', 'erin'])
  })
})
