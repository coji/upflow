/**
 * process ジョブで使う analyze → upsert → export → finalize ステップ群
 */
import type { StepContext } from '@coji/durably'
import type { Selectable } from 'kysely'
import { clearOrgCache } from '~/app/services/cache.server'
import type { TenantDB } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { exportPulls } from '~/batch/bizlogic/export-spreadsheet'
import { getPullRequestReport, upsertAnalyzedData } from '~/batch/db'
import type { AnalyzedReview, AnalyzedReviewer } from '~/batch/github/types'

import type { SqliteBusyEvent } from './run-in-worker'
import { runAnalyzeInWorker } from './run-in-worker'

interface AnalyzeResult {
  pulls: Selectable<TenantDB.PullRequests>[]
  reviews: AnalyzedReview[]
  reviewers: AnalyzedReviewer[]
  botUsers: string[]
}

interface OrganizationData {
  organizationSetting: Pick<
    Selectable<TenantDB.OrganizationSettings>,
    'releaseDetectionMethod' | 'releaseDetectionKey'
  >
  botLogins: string[]
  repositories: Selectable<TenantDB.Repositories>[]
}

export interface JobSteps {
  upsert?: boolean
  export?: boolean
}

interface AnalyzeAndFinalizeOptions {
  /** PR 番号フィルタ（undefined なら全件解析） */
  filterPrNumbers?: Map<string, Set<number>>
  /** リポジトリ単位のスキップ判定 */
  skipRepo?: (repoId: string) => boolean
  /** 各フェーズを実行するか（デフォルト全て true） */
  steps?: JobSteps
}

function formatDurationMs(durationMs: number) {
  if (durationMs < 1000) return `${durationMs}ms`
  return `${(durationMs / 1000).toFixed(1)}s`
}

function summarizeBusyEvents(events: SqliteBusyEvent[]) {
  if (events.length === 0) return null

  const retries = events.filter((event) => !event.gaveUp)
  const gaveUp = events.filter((event) => event.gaveUp)
  const totalWaitMs = retries.reduce((sum, event) => sum + event.delayMs, 0)
  const counts = new Map<string, number>()
  for (const event of events) {
    counts.set(event.entrypoint, (counts.get(event.entrypoint) ?? 0) + 1)
  }
  const byEntrypoint = [...counts.entries()]
    .map(([entrypoint, count]) => `${entrypoint}:${count}`)
    .join(', ')

  return `sqlite busy events=${events.length} retries=${retries.length} gaveUp=${gaveUp.length} totalWait=${formatDurationMs(totalWaitMs)} byWorker=[${byEntrypoint}]`
}

async function runTimedStep<T>(
  step: StepContext,
  name: string,
  action: () => Promise<T>,
) {
  const startedAt = Date.now()
  try {
    return await action()
  } finally {
    step.log.info(
      `${name} completed in ${formatDurationMs(Date.now() - startedAt)}`,
    )
  }
}

/**
 * analyze → upsert → export → finalize の共通パイプライン。
 * durably の step context を受け取り、ステップ名付きで実行する。
 */
export async function analyzeAndFinalizeSteps(
  step: StepContext,
  orgId: OrganizationId,
  organization: OrganizationData,
  // Holds the spreadsheet private key: pass it in from outside step.run so it
  // is never persisted as step output (step outputs are readable via the API).
  exportSetting: Selectable<TenantDB.ExportSettings> | null,
  options: AnalyzeAndFinalizeOptions = {},
) {
  const { filterPrNumbers, skipRepo, steps: stepFlags } = options
  const runUpsert = stepFlags?.upsert ?? true
  const runExport = stepFlags?.export ?? true

  // Analyze repos (per-repository steps)
  const repoCount = organization.repositories.length
  const allPulls: Selectable<TenantDB.PullRequests>[] = []
  const allReviews: AnalyzedReview[] = []
  const allReviewers: AnalyzedReviewer[] = []
  const allBotUsers = new Set<string>()
  const sqliteBusyEvents: SqliteBusyEvent[] = []

  for (let i = 0; i < organization.repositories.length; i++) {
    const repo = organization.repositories[i]
    if (skipRepo?.(repo.id)) continue

    // durably はステップ名で完了済みの結果を引くため、名前は org 内で一意にする。
    // repo 名だけだと別 owner の同名 repo が先の repo の結果を返し、その repo の PR が
    // upsert されないまま processed 扱いになる。
    const repoLabel = `${repo.owner}/${repo.repo}`
    const result = await step.run(`analyze:${repoLabel}`, async () => {
      return await runTimedStep(step, `analyze:${repoLabel}`, async () => {
        step.progress(i + 1, repoCount, `Analyzing ${repoLabel}...`)

        const orgSetting = organization.organizationSetting
        const prNumbers = filterPrNumbers?.get(repo.id)
        return await runAnalyzeInWorker<AnalyzeResult>(
          {
            organizationId: orgId,
            repositoryId: repo.id,
            releaseDetectionMethod:
              repo.releaseDetectionMethod ?? orgSetting.releaseDetectionMethod,
            releaseDetectionKey:
              repo.releaseDetectionKey ?? orgSetting.releaseDetectionKey,
            botLogins: organization.botLogins,
            filterPrNumbers: prNumbers ? [...prNumbers] : undefined,
          },
          {
            onSqliteBusy: (event) => sqliteBusyEvents.push(event),
          },
        )
      })
    })
    allPulls.push(...result.pulls)
    allReviews.push(...result.reviews)
    allReviewers.push(...result.reviewers)
    for (const login of result.botUsers) allBotUsers.add(login)
  }

  // Upsert
  if (runUpsert) {
    await step.run('upsert', async () => {
      await runTimedStep(step, 'upsert', async () => {
        step.progress(0, 0, 'Upserting to database...')
        await upsertAnalyzedData(orgId, {
          pulls: allPulls,
          reviews: allReviews,
          reviewers: allReviewers,
          botUsers: allBotUsers,
        })
      })
    })
  }

  // Export
  if (runExport && exportSetting) {
    await step.run('export', async () => {
      await runTimedStep(step, 'export', async () => {
        step.progress(0, 0, 'Exporting to spreadsheet...')
        try {
          // Export ALL pull requests from DB, not just the ones analyzed in this run.
          // sheet.paste() overwrites the entire sheet, so we must always export full data.
          const allPullsFromDb = await getPullRequestReport(orgId)
          await exportPulls(exportSetting, allPullsFromDb)
        } catch (e) {
          step.log.warn(`Export failed: ${e instanceof Error ? e.message : e}`)
        }
      })
    })
  }

  // Finalize
  await step.run('finalize', async () => {
    await runTimedStep(step, 'finalize', async () => {
      step.progress(0, 0, 'Finalizing...')
      clearOrgCache(orgId)
      await Promise.resolve()
    })
  })

  const busySummary = summarizeBusyEvents(sqliteBusyEvents)
  if (busySummary) {
    step.log.warn(busySummary)
  }

  return { pullCount: allPulls.length }
}

/**
 * classify job を fire-and-forget で trigger する。
 * concurrencyKey により同一 org で並行実行されない。
 */
export async function triggerClassifyStep(
  step: StepContext,
  orgId: OrganizationId,
) {
  await step.run('trigger-classify', async () => {
    try {
      const { durably } = await import('~/app/services/durably.server')
      await durably.jobs.classify.trigger(
        { organizationId: orgId, force: false },
        {
          concurrencyKey: `classify:${orgId}`,
          labels: { organizationId: orgId },
        },
      )
    } catch (e) {
      step.log.warn(
        `Failed to trigger classify: ${e instanceof Error ? e.message : e}`,
      )
    }
  })
}
