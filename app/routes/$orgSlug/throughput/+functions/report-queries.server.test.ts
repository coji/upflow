import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import type { PrType } from '~/app/libs/pr-type'
import type { HiddenPrBreakdownInput } from '~/app/services/pr-query/conditions.server'
import type { PrScope } from '~/app/services/pr-query/scope.server'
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
  countDeployedPullRequests,
  getDeployedPullRequestReport,
} from '../deployed/+functions/queries.server'
import {
  countMergedPullRequests,
  getMergedPullRequestReport,
} from '../merged/+functions/queries.server'
import {
  countOngoingPullRequests,
  getOngoingPullRequestReport,
} from '../ongoing/+functions/queries.server'

// Pins what the Merged, Deployed and Ongoing queries return for the shared
// fixture, so a change to how they select PRs shows up as a snapshot diff.

const testDir = path.join(tmpdir(), `throughput-queries-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
writeFileSync(path.join(testDir, 'data.db'), '')
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

const orgId: OrganizationId = toOrgId('test-throughput-queries')

const FROM = FIXTURE_FROM
const TO = FIXTURE_TO
function scope(
  teamId: string | null = null,
  patterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = ['normal'],
): PrScope {
  return fixtureScope(orgId, teamId, patterns, prTypes)
}

const BREAKDOWN: HiddenPrBreakdownInput = {
  prTypes: ['normal'],
  typesApplicable: true,
  enabledPatterns: WIP,
  filterActive: true,
}

describe('throughput report queries', () => {
  beforeAll(async () => {
    setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
    await seedPrScopeFixture(orgId)
  })

  afterAll(async () => {
    await closeTenantDb(orgId)
    vi.unstubAllEnvs()
  })

  test('Merged', async () => {
    const range = { from: FROM, to: TO }
    const options = { objective: 2, businessDaysOnly: true }
    expect({
      default: await getMergedPullRequestReport(scope(), range, options),
      teamA: await getMergedPullRequestReport(scope('team-a'), range, options),
      teamB: await getMergedPullRequestReport(scope('team-b'), range, options),
      calendarDays: await getMergedPullRequestReport(scope(), range, {
        objective: 2,
        businessDaysOnly: false,
      }),
      wipHiddenAllTypes: await getMergedPullRequestReport(
        scope(null, WIP, ALL_TYPES),
        range,
        options,
      ),
      count: await countMergedPullRequests(scope(), range, BREAKDOWN),
      countTeamA: await countMergedPullRequests(
        scope('team-a'),
        range,
        BREAKDOWN,
      ),
    }).toMatchSnapshot()
  })

  test('Deployed', async () => {
    const range = { from: FROM, to: TO, releaseStreamId: null }
    const streamRange = { ...range, releaseStreamId: 'stream-1' }
    const options = { objective: 3, businessDaysOnly: true }
    expect({
      default: await getDeployedPullRequestReport(scope(), range, options),
      teamB: await getDeployedPullRequestReport(
        scope('team-b'),
        range,
        options,
      ),
      calendarDays: await getDeployedPullRequestReport(scope(), range, {
        objective: 3,
        businessDaysOnly: false,
      }),
      wipHiddenAllTypes: await getDeployedPullRequestReport(
        scope(null, WIP, ALL_TYPES),
        range,
        options,
      ),
      stream: await getDeployedPullRequestReport(scope(), streamRange, options),
      count: await countDeployedPullRequests(scope(), range, BREAKDOWN),
      countStream: await countDeployedPullRequests(
        scope(),
        streamRange,
        BREAKDOWN,
      ),
    }).toMatchSnapshot()
  })

  test('Ongoing', async () => {
    vi.useFakeTimers({
      now: new Date('2026-03-16T00:00:00Z'),
      toFake: ['Date'],
    })
    expect({
      teamB: await getOngoingPullRequestReport(scope('team-b'), TO, {
        businessDaysOnly: true,
      }),
      calendarDays: await getOngoingPullRequestReport(scope(), TO, {
        businessDaysOnly: false,
      }),
      count: await countOngoingPullRequests(scope(), TO, BREAKDOWN),
    }).toMatchSnapshot()
    vi.useRealTimers()
  })
})
