import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import type { PrType } from '~/app/libs/pr-type'
import type { HiddenPrBreakdownInput } from '~/app/services/pr-query/conditions.server'
import { closeTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import {
  ALL_TYPES,
  FIXTURE_FROM,
  FIXTURE_TO,
  fixtureScope,
  seedPrScopeFixture,
  WIP,
} from '~/test/pr-scope-fixture'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import {
  type CycleTimeQuery,
  countCycleTimePullRequests,
  getCycleTimeRawData,
} from './queries.server'

// Pins what the Cycle Time queries return for the shared fixture, so a change
// to how they select PRs shows up as a snapshot diff.

const testDir = path.join(tmpdir(), `cycle-time-scope-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
writeFileSync(path.join(testDir, 'data.db'), '')
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

const orgId: OrganizationId = toOrgId('test-cycle-time-scope')

const BREAKDOWN: HiddenPrBreakdownInput = {
  prTypes: ['normal'],
  typesApplicable: true,
  enabledPatterns: WIP,
  filterActive: true,
}

const query = (overrides: Partial<CycleTimeQuery> = {}): CycleTimeQuery => ({
  basis: 'merge',
  sinceDate: FIXTURE_FROM,
  untilDate: FIXTURE_TO,
  ...overrides,
})

const scope = (
  teamId: string | null = null,
  patterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = ['normal'],
) => fixtureScope(orgId, teamId, patterns, prTypes)

describe('cycle time queries', () => {
  beforeAll(async () => {
    setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
    await seedPrScopeFixture(orgId)
  })

  afterAll(async () => {
    await closeTenantDb(orgId)
    vi.unstubAllEnvs()
  })

  test('raw data', async () => {
    expect({
      merge: await getCycleTimeRawData(scope(), query()),
      noUntil: await getCycleTimeRawData(scope(), query({ untilDate: null })),
      release: await getCycleTimeRawData(scope(), query({ basis: 'release' })),
      teamA: await getCycleTimeRawData(scope('team-a'), query()),
      teamB: await getCycleTimeRawData(scope('team-b'), query()),
      repository: await getCycleTimeRawData(
        scope(),
        query({ repositoryId: 'repo-a' }),
      ),
      stream: await getCycleTimeRawData(
        scope(),
        query({
          basis: 'release',
          repositoryId: 'repo-a',
          releaseStreamId: 'stream-1',
        }),
      ),
      wipHiddenAllTypes: await getCycleTimeRawData(
        scope(null, WIP, ALL_TYPES),
        query(),
      ),
    }).toMatchSnapshot()
  })

  test('hidden counts', async () => {
    expect({
      merge: await countCycleTimePullRequests(scope(), query(), BREAKDOWN),
      teamA: await countCycleTimePullRequests(
        scope('team-a'),
        query(),
        BREAKDOWN,
      ),
      stream: await countCycleTimePullRequests(
        scope(),
        query({ basis: 'release', releaseStreamId: 'stream-1' }),
        BREAKDOWN,
      ),
    }).toMatchSnapshot()
  })
})
