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
import {
  createFetcher,
  isPermanentCompareError,
} from '~/app/services/github-sync/fetcher'
import { GraphQLResourceMissingError } from '~/app/services/github-sync/graphql-pagination'
import { fetchAndSavePr } from '~/app/services/github-sync/fetch-and-save-pr'
import { createStore } from '~/app/services/github-sync/store.server'
import { listMissingTagRanges } from '~/app/services/github-sync/release-streams'
import type { createProcessJob } from './process.server'
import { computeAdvancedScanWatermark } from './scan-watermark'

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

      const FETCH_ALL_SENTINEL = '2000-01-01T00:00:00Z'
      const TAG_RANGE_FETCH_LIMIT = 30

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

          if (repo.releaseStreams.some((s) => s.detectionMethod === 'tags')) {
            const result = await step.run(
              `fetch-tags:${repoLabel}`,
              async () => {
                step.progress(
                  i + 1,
                  repoCount,
                  `Fetching tags: ${repoLabel}...`,
                )
                try {
                  const allTags = await fetcher.tags()
                  await store.saveTags(allTags)
                  return { tagCount: allTags.length, missingMessage: null }
                } catch (e) {
                  if (e instanceof GraphQLResourceMissingError) {
                    return { tagCount: 0, missingMessage: e.message }
                  }
                  throw e
                }
              },
            )
            if (result.missingMessage !== null) {
              throw new GraphQLResourceMissingError(result.missingMessage)
            }

            await step.run(`fetch-tag-ranges:${repoLabel}`, async () => {
              const missing = await listMissingTagRanges(
                repo.releaseStreams,
                await store.loader.tags(),
                new Set((await store.loader.tagRanges()).keys()),
              )
              const targets = missing.slice(0, TAG_RANGE_FETCH_LIMIT)
              for (let k = 0; k < targets.length; k++) {
                const { base, head } = targets[k]
                step.progress(
                  k + 1,
                  targets.length,
                  `Fetching tag ranges: ${repoLabel} (${k + 1}/${targets.length})...`,
                )
                try {
                  const commits = await fetcher.compareCommits(base, head)
                  await store.saveTagRange({ base, head, commits })
                } catch (e) {
                  if (isPermanentCompareError(e)) {
                    await store.saveTagRange({
                      base,
                      head,
                      commits: 'unusable',
                    })
                  } else {
                    step.log.warn(
                      `${repoLabel}: failed to compare ${base}...${head}, retrying next crawl: ${getErrorMessageForLog(e)}`,
                    )
                  }
                }
              }
              if (missing.length > targets.length) {
                step.log.info(
                  `${repoLabel}: ${missing.length - targets.length} tag ranges left for the next crawl`,
                )
              }
              return {
                fetched: targets.length,
                remaining: missing.length - targets.length,
              }
            })
          }

          const scanWatermark = input.refresh
            ? FETCH_ALL_SENTINEL
            : (repo.scanWatermark ?? FETCH_ALL_SENTINEL)

          const prNumberSet = input.prNumbers ? new Set(input.prNumbers) : null
          let prsToFetch: Array<{ number: number; updatedAt?: string }>
          let listStartedAt: string | null = null
          let listComplete = false
          if (prNumberSet) {
            prsToFetch = input.prNumbers?.map((n) => ({ number: n })) ?? []
          } else {
            const result = await step.run(
              `fetch-prs:${repoLabel}`,
              async () => {
                step.progress(
                  i + 1,
                  repoCount,
                  `Fetching PR list: ${repoLabel}...`,
                )
                const stopBefore =
                  input.refresh || scanWatermark === FETCH_ALL_SENTINEL
                    ? undefined
                    : scanWatermark
                const startedAt = new Date().toISOString()
                try {
                  const list = await fetcher.pullrequestList(stopBefore)
                  return {
                    prs: list.prs,
                    listComplete: list.complete,
                    listStartedAt: startedAt,
                    missingMessage: null as string | null,
                  }
                } catch (e) {
                  if (e instanceof GraphQLResourceMissingError) {
                    return {
                      prs: [] as Array<{ number: number; updatedAt: string }>,
                      listComplete: false,
                      listStartedAt: startedAt,
                      missingMessage: e.message,
                    }
                  }
                  throw e
                }
              },
            )
            if (result.missingMessage !== null) {
              throw new GraphQLResourceMissingError(result.missingMessage)
            }
            prsToFetch = result.prs
            listStartedAt = result.listStartedAt ?? null
            listComplete = result.listComplete ?? false
          }

          const repoUpdated = new Set<number>()
          for (let j = 0; j < prsToFetch.length; j++) {
            const pr = prsToFetch[j]
            const saved = await step.run(
              `fetch-pr:${repoLabel}:#${pr.number}`,
              async () => {
                step.progress(
                  j + 1,
                  prsToFetch.length,
                  `Fetching ${repoLabel}#${pr.number} (${j + 1}/${prsToFetch.length})...`,
                )
                try {
                  if (await fetchAndSavePr(fetcher, store, pr.number)) {
                    return { saved: true as const, number: pr.number }
                  }
                  step.log.warn(
                    `${repoLabel}#${pr.number} was saved by another fetch while this one read it; not saved, the next sweep lists it again`,
                  )
                  return { saved: false as const, number: pr.number }
                } catch (e) {
                  step.log.warn(
                    `Failed to fetch ${repoLabel}#${pr.number}: ${getErrorMessageForLog(e)}`,
                  )
                  return { saved: false as const, number: pr.number }
                }
              },
            )
            if (saved.saved) {
              repoUpdated.add(saved.number)
            }
          }

          if (repoUpdated.size > 0) {
            updatedPrNumbers.set(repo.id, repoUpdated)
          }

          const nextWatermark = computeAdvancedScanWatermark({
            isTargetedFetch: prNumberSet !== null,
            prsToFetch,
            savedPrNumbers: repoUpdated,
            listStartedAt,
            listComplete,
          })
          if (nextWatermark !== null) {
            await step.run(`advance-scan-watermark:${repoLabel}`, async () => {
              await store.setScanWatermark(nextWatermark)
            })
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
