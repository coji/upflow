import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, test, vi } from 'vitest'
import { AppError } from '~/app/libs/app-error'
import { closeDb } from '~/app/services/db.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import { type OrganizationId, toOrgId } from '~/app/types/organization'
import { setupTenantSchema } from '~/test/setup-tenant-db'
import { upsertExportSetting } from './mutations.server'
import { getExportSettingForDisplay } from './queries.server'

const testDir = path.join(tmpdir(), `settings-mutations-${Date.now()}`)
mkdirSync(testDir, { recursive: true })
writeFileSync(path.join(testDir, 'data.db'), '')
vi.stubEnv('UPFLOW_DATA_DIR', testDir)

let counter = 0
function createOrg(): OrganizationId {
  counter++
  const orgId = `test-settings-${Date.now()}-${counter}`
  setupTenantSchema(path.join(testDir, `tenant_${orgId}.db`))
  return toOrgId(orgId)
}

const readSetting = (orgId: OrganizationId) =>
  getTenantDb(orgId)
    .selectFrom('exportSettings')
    .select(['sheetId', 'clientEmail', 'privateKey'])
    .executeTakeFirst()

afterAll(async () => {
  await closeDb()
  vi.unstubAllEnvs()
})

const key = (n: number) => ({
  clientEmail: `sa${n}@example.iam.gserviceaccount.com`,
  privateKey: `KEY-${n}`,
})

describe('upsertExportSetting', () => {
  test('requires a key when none is saved, as an error on the key field', async () => {
    const orgId = createOrg()
    const error = await upsertExportSetting(orgId, {
      sheetId: 'sheet',
      credentials: null,
    }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({ field: 'serviceAccountKey' })
    expect(await readSetting(orgId)).toBeUndefined()
  })

  test('a blank key keeps the saved key and its service account', async () => {
    const orgId = createOrg()
    await upsertExportSetting(orgId, { sheetId: 'sheet', credentials: key(1) })
    expect(
      await upsertExportSetting(orgId, {
        sheetId: 'sheet-2',
        credentials: null,
      }),
    ).toBe(true)
    expect(await readSetting(orgId)).toEqual({ sheetId: 'sheet-2', ...key(1) })
  })

  test('a new key replaces both the key and the service account', async () => {
    const orgId = createOrg()
    await upsertExportSetting(orgId, { sheetId: 'sheet', credentials: key(1) })
    await upsertExportSetting(orgId, { sheetId: 'sheet', credentials: key(2) })
    expect(await readSetting(orgId)).toEqual({ sheetId: 'sheet', ...key(2) })
  })

  test('saving the same values reports no change', async () => {
    const orgId = createOrg()
    expect(
      await upsertExportSetting(orgId, {
        sheetId: 'sheet',
        credentials: key(1),
      }),
    ).toBe(true)
    expect(
      await upsertExportSetting(orgId, { sheetId: 'sheet', credentials: null }),
    ).toBe(false)
    expect(
      await upsertExportSetting(orgId, {
        sheetId: 'sheet',
        credentials: key(1),
      }),
    ).toBe(false)
  })
})

describe('getExportSettingForDisplay', () => {
  test('never returns the private key', async () => {
    const orgId = createOrg()
    expect(await getExportSettingForDisplay(orgId)).toBeUndefined()

    await upsertExportSetting(orgId, {
      sheetId: 'sheet',
      credentials: { clientEmail: 'sa@example.com', privateKey: 'SECRET-KEY' },
    })
    const display = await getExportSettingForDisplay(orgId)
    expect(display).toEqual({
      sheetId: 'sheet',
      clientEmail: 'sa@example.com',
      hasPrivateKey: true,
    })
    expect(JSON.stringify(display)).not.toContain('SECRET-KEY')
  })
})
