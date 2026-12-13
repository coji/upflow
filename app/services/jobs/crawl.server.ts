import { defineJob, type JobInput, type TriggerOptions } from '@coji/durably'
import { z } from 'zod'
import {
  getErrorMessage,
  getErrorMessageForLog,
} from '~/app/libs/error-message'
import { clearOrgCache } from '~/app/services/cache.server'
import { db } from '~/app/services/db.server'
import { tryLogGithubAppLinkEvent } from '~/app/services/github-app/link-events.server'
import {
  initializeMembershipsForInstallation,
  reassignCanonicalAfterLinkLoss,
  reconcileMembershipSnapshot,
} from '~/app/services/github-app/membership.server'
import { fetchInstallationRepositories } from '~/app/services/github-app/installation-repos.server'
import { resolveOctokitForRepository } from '~/app/services/github-octokit.server'
import { processConcurrencyKey } from '~/app/services/jobs/concurrency-keys.server'
import { shouldTriggerFullOrgProcessJob } from '~/app/services/jobs/crawl-process-handoff.server'
import type { OrganizationId } from '~/app/types/organization'
import { getOrganization } from '~/app/services/pr-data/queries.server'
import { createFetcher } from '~/app/services/github-sync/fetcher'
import { createStore } from '~/app/services/github-sync/store.server'
import {
  advanceScanWatermark,
  scanPullRequests,
  syncTags,
} from './crawl-repository.server'
import type { createProcessJob } from './process.server'

async function repairMembershipForLink(
  organizationId: OrganizationId,
  installationId: number,
): Promise<void> {
  try {
    const activeLink = await db
      .selectFrom('githubAppLinks')
      .select('installationId')
      .where('organizationId', '=', organizationId)
      .where('installationId', '=', installationId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst()
    if (!activeLink) return

    const snapshotStartedAt = new Date().toISOString()
    const repos = await fetchInstallationRepositories(installationId)
    await initializeMembershipsForInstallation({
      organizationId,
      installationId,
      repositories: repos,
      snapshotStartedAt,
    })
    await reconcileMembershipSnapshot({
      organizationId,
      installationId,
      repositories: repos,
      snapshotStartedAt,
      source: 'crawl_repair',
    })
    const initialized = await db
      .updateTable('githubAppLinks')
      .set({ membershipInitializedAt: new Date().toISOString() })
      .where('organizationId', '=', organizationId)
      .where('installationId', '=', installationId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst()
    if (initialized.numUpdatedRows !== 1n) {
      await reassignCanonicalAfterLinkLoss({
        organizationId,
        lostInstallationId: installationId,
        source: 'crawl_repair',
      })
      throw new Error('GitHub App link was disconnected during crawl repair')
    }
    await tryLogGithubAppLinkEvent({
      organizationId,
      installationId,
      eventType: 'membership_repaired',
      source: 'crawl_repair',
      status: 'success',
      details: { repoCount: repos.length },
    })
  } catch (e) {
    await tryLogGithubAppLinkEvent({
      organizationId,
      installationId,
      eventType: 'membership_repaired',
      source: 'crawl_repair',
      status: 'failed',
      details: { error: getErrorMessage(e) },
    })
  }
}

export interface CrawlJobDeps {
  triggerProcess: (
    input: JobInput<ReturnType<typeof createProcessJob>>,
    options: TriggerOptions,
  ) => Promise<unknown>
}

export const createCrawlJob = ({ triggerProcess }: CrawlJobDeps) =>
  defineJob({
    name: 'crawl',
    input: z.object({
      organizationId: z.string(),
      refresh: z.boolean().default(false),
      prNumbers: z.array(z.number()).optional(),
      repositoryId: z.string().optional(),
    }),
    output: z.object({
      fetchedRepos: z.number(),
      pullCount: z.number(),
      failedRepos: z
        .array(z.object({ repoLabel: z.string(), error: z.string() }))
        .default([]),
    }),
    run: async (step, input) => {
      const orgId = input.organizationId as OrganizationId

      if (input.prNumbers?.length && !input.repositoryId) {
        throw new Error('repositoryId is required when prNumbers is set')
      }

      const fullOrg = await getOrganization(orgId)

      // 出力の形を変えたら名前の版を上げる。名前が同じだと、デプロイ前に始まった run が
      // 再開したとき古い形のキャッシュ (releaseStreams の無い repositories) を読んでしまう。
      const organization = await step.run('load-organization:v2', () => {
        if (!fullOrg.organizationSetting) {
          throw new Error('No organization setting configured')
        }
        if (!fullOrg.integration) {
          throw new Error('No integration configured')
        }
        if (
          fullOrg.integration.method === 'github_app' &&
          fullOrg.githubAppLinks.filter((l) => !l.suspendedAt).length === 0
        ) {
          throw new Error('GitHub App is not connected')
        }
        if (
          fullOrg.integration.method === 'token' &&
          !fullOrg.integration.privateToken
        ) {
          throw new Error('No auth configured')
        }
        return {
          organizationSetting: fullOrg.organizationSetting,
          botLogins: fullOrg.botLogins,
          repositories: fullOrg.repositories,
        }
      })

      if (fullOrg.integration?.method === 'github_app') {
        const uninitialized = fullOrg.githubAppLinks.filter(
          (l) => l.membershipInitializedAt === null,
        )
        for (const link of uninitialized) {
          await step.run(
            `repair-membership:${link.installationId}`,
            async () => {
              await repairMembershipForLink(orgId, link.installationId)
            },
          )
        }
      }

      const updatedPrNumbers = new Map<string, Set<number>>()
      const failedRepos: Array<{ repoLabel: string; error: string }> = []

      const targetRepos = input.repositoryId
        ? organization.repositories.filter((r) => r.id === input.repositoryId)
        : organization.repositories
      if (input.repositoryId && targetRepos.length === 0) {
        step.log.warn(
          `repositoryId ${input.repositoryId} does not match any organization repository; skipping crawl`,
        )
        return { fetchedRepos: 0, pullCount: 0, failedRepos: [] }
      }
      const repoCount = targetRepos.length

      for (let i = 0; i < targetRepos.length; i++) {
        const repo = targetRepos[i]
        const repoLabel = `${repo.owner}/${repo.repo}`

        try {
          const octokit = resolveOctokitForRepository({
            integration: fullOrg.integration,
            githubAppLinks: fullOrg.githubAppLinks,
            repository: repo,
          })
          const store = createStore({
            organizationId: orgId,
            repositoryId: repo.id,
          })
          const fetcher = createFetcher({
            owner: repo.owner,
            repo: repo.repo,
            octokit,
          })

          const crawl = {
            step,
            repo,
            repoLabel,
            fetcher,
            store,
            position: { index: i, count: repoCount },
          }
          if (repo.releaseStreams.some((s) => s.detectionMethod === 'tags')) {
            await syncTags(crawl)
          }

          const { saved: repoUpdated, nextWatermark } = await scanPullRequests(
            crawl,
            input,
          )

          if (repoUpdated.size > 0) {
            updatedPrNumbers.set(repo.id, repoUpdated)
          }

          if (nextWatermark !== null) {
            await advanceScanWatermark(crawl, nextWatermark)
          }
        } catch (e) {
          const message = getErrorMessageForLog(e)
          step.log.error(
            `Failed to crawl ${repoLabel}, skipping remaining steps for this repo: ${message}`,
          )
          failedRepos.push({ repoLabel, error: message })
        }
      }

      if (!input.refresh && !input.prNumbers && updatedPrNumbers.size === 0) {
        step.log.info('No updated PRs.')
        await step.run('finalize', () => {
          clearOrgCache(orgId)
        })
      }

      if (input.prNumbers && updatedPrNumbers.size === 0) {
        step.log.warn(
          `No PRs matched or fetched for requested numbers: ${input.prNumbers.join(', ')}`,
        )
      }

      let pullCount = 0
      for (const set of updatedPrNumbers.values()) {
        pullCount += set.size
      }

      await step.run('trigger-process', async () => {
        const processOpts = {
          concurrencyKey: processConcurrencyKey(orgId),
          labels: { organizationId: orgId },
          coalesce: 'queue' as const,
        }
        if (
          shouldTriggerFullOrgProcessJob({
            refresh: input.refresh,
            repositoryId: input.repositoryId,
            prNumbers: input.prNumbers,
          })
        ) {
          await triggerProcess({ organizationId: orgId }, processOpts)
        } else {
          const scopes = [...updatedPrNumbers.entries()].map(
            ([repositoryId, set]) => ({
              repositoryId,
              prNumbers: [...set],
            }),
          )
          await triggerProcess({ organizationId: orgId, scopes }, processOpts)
        }
      })

      return { fetchedRepos: repoCount, pullCount, failedRepos }
    },
  })
