import type { StepContext } from '@coji/durably'
import { getErrorMessageForLog } from '~/app/libs/error-message'
import { fetchAndSavePr } from '~/app/services/github-sync/fetch-and-save-pr'
import {
  type createFetcher,
  isPermanentCompareError,
} from '~/app/services/github-sync/fetcher'
import { GraphQLResourceMissingError } from '~/app/services/github-sync/graphql-pagination'
import { listMissingTagRanges } from '~/app/services/github-sync/release-streams'
import type { createStore } from '~/app/services/github-sync/store.server'
import type { getOrganization } from '~/app/services/pr-data/queries.server'
import { computeAdvancedScanWatermark } from './scan-watermark'

// The per-repository part of the crawl job. Every step name here is how
// durably finds a step's saved result when a run resumes: never rename one.

const FETCH_ALL_SENTINEL = '2000-01-01T00:00:00Z'
const TAG_RANGE_FETCH_LIMIT = 30

export interface RepositoryCrawl {
  step: StepContext
  repo: Awaited<ReturnType<typeof getOrganization>>['repositories'][number]
  repoLabel: string
  fetcher: ReturnType<typeof createFetcher>
  store: ReturnType<typeof createStore>
  /** This repository's place in the run, for progress messages. */
  position: { index: number; count: number }
}

/**
 * Saves the repository's tags and the commits between consecutive release
 * tags (at most 30 ranges a run; the rest wait for the
 * next crawl). Throws GraphQLResourceMissingError when the repository is gone.
 */
export async function syncTags({
  step,
  repo,
  repoLabel,
  fetcher,
  store,
  position: { index: i, count: repoCount },
}: RepositoryCrawl): Promise<void> {
  const result = await step.run(`fetch-tags:${repoLabel}`, async () => {
    step.progress(i + 1, repoCount, `Fetching tags: ${repoLabel}...`)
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
  })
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

/**
 * Fetches and saves the PRs to look at: the requested numbers, or every PR
 * updated since the scan watermark. Returns the numbers saved and the
 * watermark to move to (null to leave it). Throws
 * GraphQLResourceMissingError when the repository is gone.
 */
export async function scanPullRequests(
  {
    step,
    repo,
    repoLabel,
    fetcher,
    store,
    position: { index: i, count: repoCount },
  }: RepositoryCrawl,
  input: { refresh: boolean; prNumbers?: number[] },
): Promise<{ saved: Set<number>; nextWatermark: string | null }> {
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
    const result = await step.run(`fetch-prs:${repoLabel}`, async () => {
      step.progress(i + 1, repoCount, `Fetching PR list: ${repoLabel}...`)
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
    })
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

  const nextWatermark = computeAdvancedScanWatermark({
    isTargetedFetch: prNumberSet !== null,
    prsToFetch,
    savedPrNumbers: repoUpdated,
    listStartedAt,
    listComplete,
  })
  return { saved: repoUpdated, nextWatermark }
}

export async function advanceScanWatermark(
  { step, repoLabel, store }: RepositoryCrawl,
  nextWatermark: string,
): Promise<void> {
  await step.run(`advance-scan-watermark:${repoLabel}`, async () => {
    await store.setScanWatermark(nextWatermark)
  })
}
