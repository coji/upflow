import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { getDefaultReleaseStream } from '~/app/services/release-streams.server'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'

vi.mock('~/app/services/db.server', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('~/app/services/db.server')>()
  const chain = {
    selectAll: () => chain,
    where: () => chain,
    executeTakeFirstOrThrow: async () => ({
      id: 'integration-1',
      provider: 'github',
    }),
  }
  return { ...original, db: { selectFrom: () => chain } }
})

const { addRepository } = await import('./mutations.server')

const testDir = path.join(tmpdir(), `add-repository-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `add-repository-${Date.now()}-${testCounter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

async function setOrganizationDetection(
  orgId: OrganizationId,
  method: 'branch' | 'tags',
  key: string,
) {
  await getTenantDb(orgId)
    .insertInto('organizationSettings')
    .values({
      id: 'settings-1',
      releaseDetectionMethod: method,
      releaseDetectionKey: key,
      updatedAt: '2026-12-01T00:00:00Z',
    })
    .onConflict((oc) =>
      oc.column('id').doUpdateSet({
        releaseDetectionMethod: method,
        releaseDetectionKey: key,
      }),
    )
    .execute()
}

describe('addRepository', () => {
  let orgId: OrganizationId

  beforeEach(() => {
    orgId = createFreshOrg()
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  test('creates a default release stream from the organization setting', async () => {
    await setOrganizationDetection(orgId, 'tags', '^v')

    const { id } = await addRepository(orgId, {
      owner: 'acme',
      repo: 'web',
      githubInstallationId: null,
    })

    expect(await getDefaultReleaseStream(getTenantDb(orgId), id)).toMatchObject(
      { detectionMethod: 'tags', detectionKey: '^v' },
    )
  })

  test('re-adding a repository resets its default stream to the organization setting', async () => {
    await setOrganizationDetection(orgId, 'branch', 'production')
    const first = await addRepository(orgId, {
      owner: 'acme',
      repo: 'web',
      githubInstallationId: null,
    })
    await setOrganizationDetection(orgId, 'branch', 'main')

    const second = await addRepository(orgId, {
      owner: 'acme',
      repo: 'web',
      githubInstallationId: null,
    })

    expect(second.id).toBe(first.id)
    const streams = await getTenantDb(orgId)
      .selectFrom('releaseStreams')
      .select(['name', 'detectionKey'])
      .execute()
    expect(streams).toEqual([{ name: 'default', detectionKey: 'main' }])
  })
})
