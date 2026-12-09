import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  batchReplacePullRequestReleaseStreams,
  upsertCompanyGithubUsers,
} from './mutations.server'

const testDir = path.join(tmpdir(), `mutations-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
const testDbPath = path.join(testDir, 'data.db')
writeFileSync(testDbPath, '')

vi.stubEnv('UPFLOW_DATA_DIR', path.dirname(testDbPath))

const orgId = toOrgId(`test-org-${Date.now()}`)

const tenantDbPath = path.join(testDir, `tenant_${orgId}.db`)
setupTenantSchema(tenantDbPath)

afterEach(async () => {
  const tenantDb = getTenantDb(orgId)
  await tenantDb.deleteFrom('companyGithubUsers').execute()
})

afterEach(async () => {
  await closeTenantDb(orgId)
})

describe('upsertCompanyGithubUsers', () => {
  test('normalizes logins to lowercase', async () => {
    await upsertCompanyGithubUsers(orgId, ['Coji', 'ALICE'])

    const tenantDb = getTenantDb(orgId)
    const rows = await tenantDb
      .selectFrom('companyGithubUsers')
      .select(['login'])
      .orderBy('login')
      .execute()

    expect(rows).toEqual([{ login: 'alice' }, { login: 'coji' }])
  })

  test('deduplicates case-variant logins into a single row', async () => {
    await upsertCompanyGithubUsers(orgId, ['Coji', 'coji', 'COJI'])

    const tenantDb = getTenantDb(orgId)
    const rows = await tenantDb
      .selectFrom('companyGithubUsers')
      .select(['login'])
      .execute()

    expect(rows).toHaveLength(1)
    expect(rows[0].login).toBe('coji')
  })

  test('inserts with isActive=0 by default', async () => {
    await upsertCompanyGithubUsers(orgId, ['bob'])

    const tenantDb = getTenantDb(orgId)
    const row = await tenantDb
      .selectFrom('companyGithubUsers')
      .select(['login', 'isActive'])
      .executeTakeFirstOrThrow()

    expect(row).toEqual({ login: 'bob', isActive: 0 })
  })

  test('does not overwrite existing rows', async () => {
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('companyGithubUsers')
      .values({
        login: 'coji',
        displayName: 'Custom Name',
        isActive: 1,
        updatedAt: new Date().toISOString(),
      })
      .execute()

    await upsertCompanyGithubUsers(orgId, ['coji'])

    const row = await tenantDb
      .selectFrom('companyGithubUsers')
      .select(['login', 'displayName', 'isActive'])
      .where('login', '=', 'coji')
      .executeTakeFirstOrThrow()

    expect(row.displayName).toBe('Custom Name')
    expect(row.isActive).toBe(1)
  })

  test('skips when given empty array', async () => {
    await upsertCompanyGithubUsers(orgId, [])

    const tenantDb = getTenantDb(orgId)
    const rows = await tenantDb
      .selectFrom('companyGithubUsers')
      .select(['login'])
      .execute()

    expect(rows).toHaveLength(0)
  })
})

describe('batchReplacePullRequestReleaseStreams', () => {
  const seed = async () => {
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('repositories')
      .values({
        id: 'repo-1',
        integrationId: 'integration-1',
        provider: 'github',
        owner: 'acme',
        repo: 'mono',
        updatedAt: '2026-12-01T00:00:00Z',
      })
      .execute()
    await tenantDb
      .insertInto('pullRequests')
      .values(
        [1, 2].map((number) => ({
          repo: 'mono',
          number,
          sourceBranch: 'feature',
          targetBranch: 'main',
          state: 'merged' as const,
          author: 'alice',
          title: `PR ${number}`,
          url: `https://example.com/${number}`,
          pullRequestCreatedAt: '2026-12-01T00:00:00Z',
          repositoryId: 'repo-1',
        })),
      )
      .execute()
    await tenantDb
      .insertInto('releaseStreams')
      .values([
        {
          id: 's-api',
          repositoryId: 'repo-1',
          name: 'api',
          detectionMethod: 'tags',
          detectionKey: '^api/',
          displayOrder: 0,
        },
        {
          id: 's-app',
          repositoryId: 'repo-1',
          name: 'app',
          detectionMethod: 'tags',
          detectionKey: '^release/app/',
          displayOrder: 1,
        },
      ])
      .execute()
    await tenantDb
      .insertInto('pullRequestReleaseStreams')
      .values([
        {
          repositoryId: 'repo-1',
          pullRequestNumber: 1,
          releaseStreamId: 's-api',
          releasedAt: null,
        },
        {
          repositoryId: 'repo-1',
          pullRequestNumber: 2,
          releaseStreamId: 's-app',
          releasedAt: null,
        },
      ])
      .execute()
  }

  afterEach(async () => {
    const tenantDb = getTenantDb(orgId)
    await tenantDb.deleteFrom('pullRequestReleaseStreams').execute()
    await tenantDb.deleteFrom('pullRequests').execute()
    await tenantDb.deleteFrom('releaseStreams').execute()
    await tenantDb.deleteFrom('repositories').execute()
  })

  test('replaces the rows of analysed PRs only and drops rows of deleted streams', async () => {
    await seed()

    await batchReplacePullRequestReleaseStreams(orgId, [
      {
        repositoryId: 'repo-1',
        pullRequestNumber: 1,
        streams: [
          { releaseStreamId: 's-app', releasedAt: '2026-12-03T09:00:00Z' },
          { releaseStreamId: 's-deleted', releasedAt: null },
        ],
      },
    ])

    const rows = await getTenantDb(orgId)
      .selectFrom('pullRequestReleaseStreams')
      .select(['pullRequestNumber', 'releaseStreamId', 'releasedAt'])
      .orderBy('pullRequestNumber')
      .execute()
    expect(rows).toEqual([
      {
        pullRequestNumber: 1,
        releaseStreamId: 's-app',
        releasedAt: '2026-12-03T09:00:00Z',
      },
      { pullRequestNumber: 2, releaseStreamId: 's-app', releasedAt: null },
    ])
  })

  test('clears the rows of a PR that no longer belongs to any stream', async () => {
    await seed()

    await batchReplacePullRequestReleaseStreams(orgId, [
      { repositoryId: 'repo-1', pullRequestNumber: 2, streams: [] },
    ])

    const rows = await getTenantDb(orgId)
      .selectFrom('pullRequestReleaseStreams')
      .select('pullRequestNumber')
      .execute()
    expect(rows).toEqual([{ pullRequestNumber: 1 }])
  })
})
