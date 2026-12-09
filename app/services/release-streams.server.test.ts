import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  getDefaultReleaseStream,
  listPendingReleasePrNumbers,
  listReleaseStreamsByRepository,
  upsertDefaultReleaseStream,
} from '~/app/services/release-streams.server'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'

const testDir = path.join(tmpdir(), `release-streams-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `release-streams-${Date.now()}-${testCounter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

async function seedRepository(orgId: OrganizationId, id: string) {
  await getTenantDb(orgId)
    .insertInto('repositories')
    .values({
      id,
      integrationId: 'integration-1',
      provider: 'github',
      owner: 'acme',
      repo: id,
      updatedAt: '2026-12-01T00:00:00Z',
    })
    .execute()
}

describe('release stream queries and mutations', () => {
  let orgId: OrganizationId

  beforeEach(() => {
    orgId = createFreshOrg()
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  test('upsertDefaultReleaseStream creates the default stream, then updates it in place', async () => {
    await seedRepository(orgId, 'repo-1')
    const tenantDb = getTenantDb(orgId)

    await upsertDefaultReleaseStream(tenantDb, 'repo-1', {
      detectionMethod: 'branch',
      detectionKey: 'production',
    })
    const created = await getDefaultReleaseStream(tenantDb, 'repo-1')

    await upsertDefaultReleaseStream(tenantDb, 'repo-1', {
      detectionMethod: 'tags',
      detectionKey: '^web/',
    })
    const updated = await getDefaultReleaseStream(tenantDb, 'repo-1')

    expect(created).toMatchObject({
      name: 'default',
      detectionMethod: 'branch',
      detectionKey: 'production',
      pathFilter: null,
      displayOrder: 0,
    })
    expect(updated).toMatchObject({
      id: created?.id,
      detectionMethod: 'tags',
      detectionKey: '^web/',
    })
    expect(
      await tenantDb
        .selectFrom('releaseStreams')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .executeTakeFirstOrThrow(),
    ).toEqual({ n: 1 })
  })

  test('getDefaultReleaseStream returns null for a repository without streams', async () => {
    await seedRepository(orgId, 'repo-1')
    expect(await getDefaultReleaseStream(getTenantDb(orgId), 'repo-1')).toBe(
      null,
    )
  })

  test('listReleaseStreamsByRepository groups streams by repository in display order', async () => {
    await seedRepository(orgId, 'repo-1')
    await seedRepository(orgId, 'repo-2')
    const tenantDb = getTenantDb(orgId)
    await tenantDb
      .insertInto('releaseStreams')
      .values([
        {
          id: 's1',
          repositoryId: 'repo-1',
          name: 'web',
          detectionMethod: 'tags',
          detectionKey: '^web/',
          displayOrder: 1,
        },
        {
          id: 's2',
          repositoryId: 'repo-1',
          name: 'default',
          detectionMethod: 'branch',
          detectionKey: 'main',
          displayOrder: 0,
        },
        {
          id: 's3',
          repositoryId: 'repo-2',
          name: 'default',
          detectionMethod: 'branch',
          detectionKey: 'production',
          displayOrder: 0,
        },
      ])
      .execute()

    const byRepo = await listReleaseStreamsByRepository(tenantDb)

    expect(byRepo.get('repo-1')?.map((s) => s.id)).toEqual(['s2', 's1'])
    expect(byRepo.get('repo-2')?.map((s) => s.id)).toEqual(['s3'])
  })

  test('listPendingReleasePrNumbers returns merged PRs without a release and PRs with an unreleased stream', async () => {
    await seedRepository(orgId, 'repo-1')
    await seedRepository(orgId, 'repo-2')
    const tenantDb = getTenantDb(orgId)
    const pr = (
      repositoryId: string,
      number: number,
      mergedAt: string | null,
      releasedAt: string | null,
    ) => ({
      repo: repositoryId,
      number,
      sourceBranch: 'feature',
      targetBranch: 'main',
      state: mergedAt ? 'merged' : 'open',
      author: 'alice',
      title: `PR ${number}`,
      url: `https://example.com/${number}`,
      pullRequestCreatedAt: '2026-12-01T00:00:00Z',
      mergedAt,
      releasedAt,
      repositoryId,
    })
    await tenantDb
      .insertInto('pullRequests')
      .values([
        pr('repo-1', 1, '2026-12-01T10:00:00Z', null),
        pr('repo-1', 2, '2026-12-01T10:00:00Z', '2026-12-01T19:00:00Z'),
        pr('repo-1', 3, '2026-12-01T10:00:00Z', '2026-12-01T19:00:00Z'),
        pr('repo-1', 4, null, null),
        pr('repo-2', 5, '2026-12-01T10:00:00Z', null),
      ] as never)
      .execute()
    await tenantDb
      .insertInto('releaseStreams')
      .values({
        id: 's-app',
        repositoryId: 'repo-1',
        name: 'app',
        detectionMethod: 'tags',
        detectionKey: '^release/app/',
        displayOrder: 0,
      })
      .execute()
    await tenantDb
      .insertInto('pullRequestReleaseStreams')
      .values({
        repositoryId: 'repo-1',
        pullRequestNumber: 3,
        releaseStreamId: 's-app',
        releasedAt: null,
      })
      .execute()

    expect(await listPendingReleasePrNumbers(tenantDb, 'repo-1')).toEqual(
      new Set([1, 3]),
    )
  })
})
