import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { closeTenantDb, getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  createReleaseStream,
  deleteReleaseStream,
  type ReleaseStreamInput,
  updateReleaseStream,
} from './mutations.server'
import {
  listReleaseStreams,
  listUnassignedPullRequests,
  previewReleaseStream,
} from './queries.server'

const testDir = path.join(tmpdir(), `release-streams-route-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let testCounter = 0
function createFreshOrg(): OrganizationId {
  testCounter++
  const orgId = `release-streams-route-${Date.now()}-${testCounter}`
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

async function seedMergedPull(
  orgId: OrganizationId,
  repositoryId: string,
  number: number,
  files: string[],
  targetBranch = 'main',
) {
  const mergedAt = `2026-12-0${number}T00:00:00Z`
  const tenantDb = getTenantDb(orgId)
  await tenantDb
    .insertInto('pullRequests')
    .values({
      repositoryId,
      repo: repositoryId,
      number,
      sourceBranch: `feature-${number}`,
      targetBranch,
      state: 'merged',
      author: 'alice',
      title: `PR ${number}`,
      url: `https://github.com/acme/${repositoryId}/pull/${number}`,
      pullRequestCreatedAt: mergedAt,
      mergedAt,
    })
    .execute()
  await tenantDb
    .insertInto('githubRawData')
    .values({
      repositoryId,
      pullRequestNumber: number,
      pullRequest: JSON.stringify({
        number,
        files: files.map((p) => ({ path: p, additions: 1, deletions: 0 })),
      }),
      commits: '[]',
      reviews: '[]',
      discussions: '[]',
    } as never)
    .execute()
}

const web: ReleaseStreamInput = {
  name: 'web',
  detectionMethod: 'tags',
  detectionKey: '^web-v',
  pathFilter: 'apps/web/**',
  displayOrder: 0,
}

describe('release stream settings', () => {
  let orgId: OrganizationId

  beforeEach(async () => {
    orgId = createFreshOrg()
    await seedRepository(orgId, 'repo-1')
    await seedRepository(orgId, 'repo-2')
  })

  afterEach(async () => {
    await closeTenantDb(orgId)
  })

  test('create, update and delete a stream', async () => {
    await createReleaseStream(orgId, 'repo-1', web)
    const [created] = await listReleaseStreams(orgId, 'repo-1')
    expect(created).toMatchObject({ ...web, assignedCount: 0 })

    await updateReleaseStream(orgId, 'repo-1', created.id, {
      ...web,
      name: 'frontend',
      pathFilter: null,
    })
    expect(await listReleaseStreams(orgId, 'repo-1')).toMatchObject([
      { id: created.id, name: 'frontend', pathFilter: null },
    ])

    await deleteReleaseStream(orgId, 'repo-1', created.id)
    expect(await listReleaseStreams(orgId, 'repo-1')).toEqual([])
  })

  test('a duplicate name in the same repository is rejected, but another repository may reuse it', async () => {
    await createReleaseStream(orgId, 'repo-1', web)
    await expect(createReleaseStream(orgId, 'repo-1', web)).rejects.toThrow(
      'A stream named "web" already exists',
    )
    await expect(
      createReleaseStream(orgId, 'repo-1', web),
    ).rejects.toMatchObject({ field: 'name' })
    await createReleaseStream(orgId, 'repo-2', web)

    await createReleaseStream(orgId, 'repo-1', { ...web, name: 'api' })
    const api = (await listReleaseStreams(orgId, 'repo-1')).find(
      (s) => s.name === 'api',
    )
    await expect(
      updateReleaseStream(orgId, 'repo-1', api?.id ?? '', web),
    ).rejects.toThrow('A stream named "web" already exists')
  })

  test('update and delete only touch streams of the given repository', async () => {
    await createReleaseStream(orgId, 'repo-2', web)
    const [other] = await listReleaseStreams(orgId, 'repo-2')

    await expect(
      updateReleaseStream(orgId, 'repo-1', other.id, { ...web, name: 'x' }),
    ).rejects.toThrow('Release stream not found')
    await expect(
      deleteReleaseStream(orgId, 'repo-1', other.id),
    ).rejects.toThrow('Release stream not found')
    expect(await listReleaseStreams(orgId, 'repo-2')).toMatchObject([
      { id: other.id, name: 'web' },
    ])
  })

  test('listReleaseStreams counts the pull requests assigned to each stream', async () => {
    await seedMergedPull(orgId, 'repo-1', 1, ['apps/web/a.ts'])
    await seedMergedPull(orgId, 'repo-1', 2, ['apps/web/b.ts'])
    await createReleaseStream(orgId, 'repo-1', web)
    await createReleaseStream(orgId, 'repo-1', {
      ...web,
      name: 'api',
      displayOrder: 1,
    })
    const [stream] = await listReleaseStreams(orgId, 'repo-1')
    await getTenantDb(orgId)
      .insertInto('pullRequestReleaseStreams')
      .values(
        [1, 2].map((n) => ({
          repositoryId: 'repo-1',
          pullRequestNumber: n,
          releaseStreamId: stream.id,
          releasedAt: null,
        })),
      )
      .execute()

    expect(
      (await listReleaseStreams(orgId, 'repo-1')).map((s) => [
        s.name,
        Number(s.assignedCount),
      ]),
    ).toEqual([
      ['web', 2],
      ['api', 0],
    ])
  })

  test('previewReleaseStream matches stored tags and recent pull requests by path', async () => {
    await seedMergedPull(orgId, 'repo-1', 1, ['apps/web/a.ts'])
    await seedMergedPull(orgId, 'repo-1', 2, ['apps/api/b.ts'])
    await seedMergedPull(orgId, 'repo-1', 3, ['README.md', 'apps/web/c.ts'])

    const beforeTags = await previewReleaseStream(orgId, 'repo-1', web)
    expect(beforeTags.tags).toEqual({ matchedCount: null, latest: [] })

    await getTenantDb(orgId)
      .insertInto('githubRawTags')
      .values({
        repositoryId: 'repo-1',
        tags: JSON.stringify([
          { name: 'web-v1', sha: 'a', committedAt: '2026-12-01T00:00:00Z' },
          { name: 'api-v1', sha: 'b', committedAt: '2026-12-02T00:00:00Z' },
          { name: 'web-v2', sha: 'c', committedAt: '2026-12-03T00:00:00Z' },
        ]),
      } as never)
      .execute()

    const preview = await previewReleaseStream(orgId, 'repo-1', web)
    expect(preview.tags).toEqual({
      matchedCount: 2,
      latest: [
        { name: 'web-v2', committedAt: '2026-12-03T00:00:00Z' },
        { name: 'web-v1', committedAt: '2026-12-01T00:00:00Z' },
      ],
    })
    expect(preview.branch).toBeNull()
    expect(preview.paths).toEqual({
      scanned: 3,
      matchedCount: 2,
      samples: [
        { number: 3, title: 'PR 3' },
        { number: 1, title: 'PR 1' },
      ],
    })
  })

  test('previewReleaseStream counts merges into the branch for branch streams', async () => {
    await seedMergedPull(orgId, 'repo-1', 1, ['a.ts'], 'production')
    await seedMergedPull(orgId, 'repo-1', 2, ['b.ts'], 'main')

    const preview = await previewReleaseStream(orgId, 'repo-1', {
      detectionMethod: 'branch',
      detectionKey: 'production',
      pathFilter: null,
    })
    expect(preview.tags).toBeNull()
    expect(preview.branch).toEqual({ mergedCount: 1 })
    expect(preview.paths.matchedCount).toBe(2)
  })

  test('listUnassignedPullRequests lists pull requests no stream path matches', async () => {
    await seedMergedPull(orgId, 'repo-1', 1, ['apps/web/a.ts'])
    await seedMergedPull(orgId, 'repo-1', 2, ['docs/x.md'])
    await seedMergedPull(orgId, 'repo-1', 3, ['apps/api/b.ts'])

    expect(
      await listUnassignedPullRequests(orgId, 'repo-1', [
        'apps/web/**',
        'apps/api/**',
      ]),
    ).toEqual({ scanned: 3, count: 1, pulls: [{ number: 2, title: 'PR 2' }] })

    expect(
      await listUnassignedPullRequests(orgId, 'repo-1', ['apps/web/**', null]),
    ).toEqual({ scanned: 0, count: 0, pulls: [] })
  })
})
