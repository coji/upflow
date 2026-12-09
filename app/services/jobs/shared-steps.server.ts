import type { JobInput, StepContext, TriggerOptions } from '@coji/durably'
import type { Selectable } from 'kysely'
import { clearOrgCache } from '~/app/services/cache.server'
import type { TenantDB } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { exportPulls } from '~/app/services/pr-analysis/export-spreadsheet.server'
import { upsertAnalyzedData } from '~/app/services/pr-data/mutations.server'
import { getPullRequestReport } from '~/app/services/pr-data/queries.server'
import type { ReleaseStreamConfig } from '~/app/services/github-sync/release-streams'
import type { ReleaseStream } from '~/app/services/release-streams.server'
import type {
  AnalyzedPullRequestReleaseStreams,
  AnalyzedReview,
  AnalyzedReviewer,
} from '~/app/services/github-sync/types'

import type { classifyJob } from './classify.server'
import type { SqliteBusyEvent } from './run-in-worker'
import { runAnalyzeInWorker } from './run-in-worker'

interface AnalyzeResult {
  pulls: Selectable<TenantDB.PullRequests>[]
  reviews: AnalyzedReview[]
  reviewers: AnalyzedReviewer[]
  releaseStreams: AnalyzedPullRequestReleaseStreams[]
  botUsers: string[]
}

interface OrganizationData {
  organizationSetting: Pick<
    Selectable<TenantDB.OrganizationSettings>,
    'releaseDetectionMethod' | 'releaseDetectionKey'
  >
  botLogins: string[]
  repositories: (Selectable<TenantDB.Repositories> & {
    releaseStreams: ReleaseStream[]
  })[]
}

export interface JobSteps {
  upsert?: boolean
  export?: boolean
}

interface AnalyzeAndFinalizeOptions {
  filterPrNumbers?: Map<string, Set<number>>
  skipRepo?: (repoId: string) => boolean
  steps?: JobSteps
}

/** ストリームが無い repo は、組織設定から作った catch-all のストリーム 1 本で判定する */
export function toReleaseStreamConfigs(
  streams: readonly ReleaseStream[],
  organizationSetting: OrganizationData['organizationSetting'],
): ReleaseStreamConfig[] {
  if (streams.length === 0) {
    return [
      {
        id: null,
        detectionMethod: organizationSetting.releaseDetectionMethod,
        detectionKey: organizationSetting.releaseDetectionKey,
        pathFilter: null,
      },
    ]
  }
  return streams.map((s) => ({
    id: s.id,
    detectionMethod: s.detectionMethod,
    detectionKey: s.detectionKey,
    pathFilter: s.pathFilter,
  }))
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

  const repoCount = organization.repositories.length
  const allPulls: Selectable<TenantDB.PullRequests>[] = []
  const allReviews: AnalyzedReview[] = []
  const allReviewers: AnalyzedReviewer[] = []
  const allReleaseStreams: AnalyzedPullRequestReleaseStreams[] = []
  const allBotUsers = new Set<string>()
  const sqliteBusyEvents: SqliteBusyEvent[] = []

  for (let i = 0; i < organization.repositories.length; i++) {
    const repo = organization.repositories[i]
    if (skipRepo?.(repo.id)) continue

    // durably はステップ名で完了済みの結果を引くため、名前は org 内で一意にする。
    // repo 名だけだと別 owner の同名 repo が先の repo の結果を返し、その repo の PR が
    // upsert されないまま processed 扱いになる。
    // 出力の形を変えたら版を上げる (v2: releaseStreams を足した)。デプロイをまたいで再開した
    // run が古い形のキャッシュを読むと、ストリームとの対応を空で上書きしてしまう。
    const repoLabel = `${repo.owner}/${repo.repo}`
    const result = await step.run(`analyze:v2:${repoLabel}`, async () => {
      return await runTimedStep(step, `analyze:${repoLabel}`, async () => {
        step.progress(i + 1, repoCount, `Analyzing ${repoLabel}...`)

        const prNumbers = filterPrNumbers?.get(repo.id)
        return await runAnalyzeInWorker<AnalyzeResult>(
          {
            organizationId: orgId,
            repositoryId: repo.id,
            releaseStreams: toReleaseStreamConfigs(
              repo.releaseStreams,
              organization.organizationSetting,
            ),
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
    allReleaseStreams.push(...result.releaseStreams)
    for (const login of result.botUsers) allBotUsers.add(login)
  }

  if (runUpsert) {
    await step.run('upsert', async () => {
      await runTimedStep(step, 'upsert', async () => {
        step.progress(0, 0, 'Upserting to database...')
        await upsertAnalyzedData(orgId, {
          pulls: allPulls,
          reviews: allReviews,
          reviewers: allReviewers,
          releaseStreams: allReleaseStreams,
          botUsers: allBotUsers,
        })
      })
    })
  }

  if (runExport && exportSetting) {
    await step.run('export', async () => {
      await runTimedStep(step, 'export', async () => {
        step.progress(0, 0, 'Exporting to spreadsheet...')
        try {
          const allPullsFromDb = await getPullRequestReport(orgId)
          await exportPulls(exportSetting, allPullsFromDb)
        } catch (e) {
          step.log.warn(`Export failed: ${e instanceof Error ? e.message : e}`)
        }
      })
    })
  }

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

export type TriggerClassify = (
  input: JobInput<typeof classifyJob>,
  options: TriggerOptions,
) => Promise<unknown>

export async function triggerClassifyStep(
  step: StepContext,
  orgId: OrganizationId,
  triggerClassify: TriggerClassify,
) {
  await step.run('trigger-classify', async () => {
    try {
      await triggerClassify(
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
