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
  countOpenPRInventory,
  getOpenPRInventoryRawData,
} from './queries.server'

// Pins what the Inventory queries return for the shared fixture, so a change
// to how they select PRs shows up as a snapshot diff.

const testDir = path.join(tmpdir(), `inventory-scope-test-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
writeFileSync(path.join(testDir, 'data.db'), '')
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

const orgId: OrganizationId = toOrgId('test-inventory-scope')

const scope = (
  teamId: string | null = null,
  patterns: readonly PrFilterPattern[] = [],
  prTypes: readonly PrType[] = ['normal'],
) => fixtureScope(orgId, teamId, patterns, prTypes)

const BREAKDOWN: HiddenPrBreakdownInput = {
  prTypes: ['normal'],
  typesApplicable: true,
  enabledPatterns: WIP,
  filterActive: true,
}

describe('inventory queries', () => {
  beforeAll(async () => {
    setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
    await seedPrScopeFixture(orgId)
  })

  afterAll(async () => {
    await closeTenantDb(orgId)
    vi.unstubAllEnvs()
  })

  test('raw data and hidden counts', async () => {
    const query = {
      sinceDate: FIXTURE_FROM,
      now: FIXTURE_TO,
      excludeBots: true,
    }
    const withBots = { ...query, excludeBots: false }
    expect({
      default: await getOpenPRInventoryRawData(scope(), query),
      teamB: await getOpenPRInventoryRawData(scope('team-b'), query),
      withBots: await getOpenPRInventoryRawData(scope(), withBots),
      wipHiddenAllTypes: await getOpenPRInventoryRawData(
        scope(null, WIP, ALL_TYPES),
        query,
      ),
      withBotsAllTypes: await getOpenPRInventoryRawData(
        scope(null, [], ALL_TYPES),
        withBots,
      ),
      count: await countOpenPRInventory(scope(), query, BREAKDOWN),
      countWithBots: await countOpenPRInventory(scope(), withBots, BREAKDOWN),
    }).toMatchSnapshot()
  })
})
