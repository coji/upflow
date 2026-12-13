import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import { listPullRequests } from './queries.server'

const testDir = path.join(tmpdir(), `repo-pulls-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)
const orgId = toOrgId('org-pulls')

const pr = (
  number: number,
  title: string,
  author: string,
  repositoryId = 'repo-1',
) => ({
  repo: 'web',
  number,
  sourceBranch: `feature/${number}`,
  targetBranch: 'main',
  state: 'merged' as const,
  author,
  title,
  url: `https://github.com/acme/web/pull/${number}`,
  pullRequestCreatedAt: '2026-03-01T00:00:00Z',
  repositoryId,
})

beforeAll(async () => {
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  const now = '2026-03-01T00:00:00Z'
  await getTenantDb(orgId)
    .insertInto('repositories')
    .values(
      ['repo-1', 'repo-2'].map((id) => ({
        id,
        integrationId: 'int-1',
        provider: 'github' as const,
        owner: 'acme',
        repo: id,
        updatedAt: now,
      })),
    )
    .execute()
  await getTenantDb(orgId)
    .insertInto('pullRequests')
    .values([
      ...Array.from({ length: 25 }, (_, i) =>
        pr(i + 1, `Change ${i + 1}`, 'alice'),
      ),
      pr(101, 'Add SSO login flow', 'bob'),
      pr(102, 'Fix 100% CPU on login', 'carol'),
      pr(7, 'Other repository', 'alice', 'repo-2'),
    ])
    .execute()
})

afterAll(async () => {
  await closeTenantDb(orgId)
  vi.unstubAllEnvs()
})

const list = (query: string, currentPage = 1, pageSize = 10) =>
  listPullRequests({
    organizationId: orgId,
    repositoryId: 'repo-1',
    query,
    currentPage,
    pageSize,
  })

describe('listPullRequests', () => {
  test('pages through the repository newest first', async () => {
    const first = await list('')
    expect(first.pagination).toEqual({
      currentPage: 1,
      pageSize: 10,
      totalPages: 3,
      totalItems: 27,
    })
    expect(first.pulls.map((p) => p.number)).toEqual([
      102, 101, 25, 24, 23, 22, 21, 20, 19, 18,
    ])
    const last = await list('', 3)
    expect(last.pulls.map((p) => p.number)).toEqual([7, 6, 5, 4, 3, 2, 1])
  })

  test('a page past the end shows the last page', async () => {
    expect((await list('', 99)).pagination.currentPage).toBe(3)
  })

  test.each([
    ['part of a title, any case', 'sso', [101]],
    ['an author', 'carol', [102]],
    ['a number', '#101', [101]],
    ['a LIKE wildcard as plain text', '100%', [102]],
  ])('finds by %s', async (_, query, numbers) => {
    const { pulls, pagination } = await list(query)
    expect(pulls.map((p) => p.number)).toEqual(numbers)
    expect(pagination.totalItems).toBe(numbers.length)
  })

  test('a bare number also matches titles that contain it', async () => {
    expect((await list('2', 1, 50)).pulls.map((p) => p.number)).toContain(2)
    expect((await list('2', 1, 50)).pulls.map((p) => p.number)).toContain(12)
  })
})
