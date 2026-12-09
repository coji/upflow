import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  findDefaultReleaseStream,
  getDefaultReleaseStream,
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

describe('findDefaultReleaseStream', () => {
  test('returns the stream named default', () => {
    expect(
      findDefaultReleaseStream([{ name: 'web' }, { name: 'default' }]),
    ).toEqual({ name: 'default' })
  })

  test('returns null when there is no default stream', () => {
    expect(findDefaultReleaseStream([{ name: 'web' }])).toBeNull()
    expect(findDefaultReleaseStream([])).toBeNull()
  })
})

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
})
