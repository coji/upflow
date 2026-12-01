import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export type ProcessWorkSet = Array<{
  repositoryId: string
  prs: Array<[number, string]>
}>

export async function collectProcessWorkSet(
  orgId: OrganizationId,
  options: {
    fullOrg: boolean
    include?: Array<{ repositoryId: string; prNumbers: number[] }>
  },
): Promise<ProcessWorkSet> {
  const tenantDb = getTenantDb(orgId)
  const rows = await tenantDb
    .selectFrom('githubRawData')
    .select(['repositoryId', 'pullRequestNumber', 'fetchedAt', 'processedAt'])
    .execute()

  const included = new Set(
    (options.include ?? []).flatMap((s) =>
      s.prNumbers.map((n) => `${s.repositoryId}#${n}`),
    ),
  )

  const byRepo = new Map<string, Array<[number, string]>>()
  for (const row of rows) {
    const isTarget =
      options.fullOrg ||
      row.processedAt !== row.fetchedAt ||
      included.has(`${row.repositoryId}#${row.pullRequestNumber}`)
    if (!isTarget) continue
    const prs = byRepo.get(row.repositoryId) ?? []
    prs.push([row.pullRequestNumber, row.fetchedAt])
    byRepo.set(row.repositoryId, prs)
  }

  return [...byRepo.entries()].map(([repositoryId, prs]) => ({
    repositoryId,
    prs,
  }))
}

export async function markProcessed(
  orgId: OrganizationId,
  workSet: ProcessWorkSet,
): Promise<void> {
  const tenantDb = getTenantDb(orgId)
  await tenantDb.transaction().execute(async (trx) => {
    for (const { repositoryId, prs } of workSet) {
      for (const [prNumber, fetchedAt] of prs) {
        await trx
          .updateTable('githubRawData')
          .set({ processedAt: fetchedAt })
          .where('repositoryId', '=', repositoryId)
          .where('pullRequestNumber', '=', prNumber)
          .where('fetchedAt', '=', fetchedAt)
          .execute()
      }
    }
  })
}
