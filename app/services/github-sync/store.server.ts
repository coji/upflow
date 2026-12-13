import type SQLite from 'better-sqlite3'
import { getTenantDb, getTenantRawDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import type {
  ShapedGitHubCommit,
  ShapedGitHubPullRequest,
  ShapedGitHubReview,
  ShapedGitHubReviewComment,
  ShapedGitHubTag,
  ShapedTimelineItem,
} from './model'
import { tagRangeKey } from './release-detect'
import type { TagRangeCommits } from './types'

interface createStoreProps {
  organizationId: OrganizationId
  repositoryId: string
}

interface ParsedRow {
  pullRequest: ShapedGitHubPullRequest
  commits: ShapedGitHubCommit[]
  reviews: ShapedGitHubReview[]
  discussions: ShapedGitHubReviewComment[]
  timelineItems: ShapedTimelineItem[]
}

export const nextFetchedAt = (now: Date, current: string | null): string => {
  const stamp = now.toISOString()
  if (current === null || stamp > current) return stamp
  return new Date(Date.parse(current) + 1).toISOString()
}

export const createStore = ({
  organizationId,
  repositoryId,
}: createStoreProps) => {
  const db = getTenantDb(organizationId)

  const getFetchedAt = async (prNumber: number): Promise<string | null> => {
    const row = await db
      .selectFrom('githubRawData')
      .select('fetchedAt')
      .where('repositoryId', '=', repositoryId)
      .where('pullRequestNumber', '=', prNumber)
      .executeTakeFirst()
    return row?.fetchedAt ?? null
  }

  const getFetchedAtByPr = async (): Promise<Map<number, string>> => {
    const rows = await db
      .selectFrom('githubRawData')
      .select(['pullRequestNumber', 'fetchedAt'])
      .where('repositoryId', '=', repositoryId)
      .execute()
    return new Map(rows.map((r) => [r.pullRequestNumber, r.fetchedAt]))
  }

  const savePrData = async (
    pr: ShapedGitHubPullRequest,
    data: {
      commits: ShapedGitHubCommit[]
      reviews: ShapedGitHubReview[]
      discussions: ShapedGitHubReviewComment[]
      timelineItems?: ShapedTimelineItem[]
    },
    expectedFetchedAt: string | null,
    now: Date = new Date(),
  ): Promise<boolean> => {
    const fetchedAt = nextFetchedAt(now, expectedFetchedAt)
    const result = await db
      .insertInto('githubRawData')
      .values({
        repositoryId,
        pullRequestNumber: pr.number,
        pullRequest: JSON.stringify(pr),
        commits: JSON.stringify(data.commits),
        reviews: JSON.stringify(data.reviews),
        discussions: JSON.stringify(data.discussions),
        timelineItems: data.timelineItems
          ? JSON.stringify(data.timelineItems)
          : null,
        updatedAt: pr.updatedAt ?? null,
        fetchedAt,
      })
      .onConflict((oc) => {
        const target = oc.columns(['repositoryId', 'pullRequestNumber'])
        if (expectedFetchedAt === null) return target.doNothing()
        return target
          .doUpdateSet((eb) => ({
            pullRequest: eb.ref('excluded.pullRequest'),
            commits: eb.ref('excluded.commits'),
            reviews: eb.ref('excluded.reviews'),
            discussions: eb.ref('excluded.discussions'),
            timelineItems: eb.ref('excluded.timelineItems'),
            updatedAt: eb.ref('excluded.updatedAt'),
            fetchedAt: eb.ref('excluded.fetchedAt'),
          }))
          .where('githubRawData.fetchedAt', '=', expectedFetchedAt)
      })
      .executeTakeFirst()
    return (result.numInsertedOrUpdatedRows ?? 0n) > 0n
  }

  const updatePrMetadata = async (
    items: Array<{ pr: ShapedGitHubPullRequest; expectedFetchedAt: string }>,
    now: Date = new Date(),
  ) => {
    let updated = 0
    for (const { pr, expectedFetchedAt } of items) {
      const result = await db
        .updateTable('githubRawData')
        .set({
          pullRequest: JSON.stringify(pr),
          updatedAt: pr.updatedAt ?? null,
          fetchedAt: nextFetchedAt(now, expectedFetchedAt),
        })
        .where('repositoryId', '=', repositoryId)
        .where('pullRequestNumber', '=', pr.number)
        .where('fetchedAt', '=', expectedFetchedAt)
        .execute()
      if (result[0].numUpdatedRows > 0n) {
        updated++
      }
    }
    return updated
  }

  const saveTags = async (tags: ShapedGitHubTag[]) => {
    await db
      .insertInto('githubRawTags')
      .values({
        repositoryId,
        tags: JSON.stringify(tags),
      })
      .onConflict((oc) =>
        oc.columns(['repositoryId']).doUpdateSet((eb) => ({
          tags: eb.ref('excluded.tags'),
        })),
      )
      .execute()
  }

  const saveTagRange = async (range: {
    base: string
    head: string
    commits: TagRangeCommits
  }) => {
    await db
      .insertInto('githubRawTagRanges')
      .values({
        repositoryId,
        baseSha: range.base,
        headSha: range.head,
        commitShas:
          range.commits === 'unusable' ? null : JSON.stringify(range.commits),
      })
      .onConflict((oc) =>
        oc
          .columns(['repositoryId', 'baseSha', 'headSha'])
          .doUpdateSet((eb) => ({
            commitShas: eb.ref('excluded.commitShas'),
            fetchedAt: eb.ref('excluded.fetchedAt'),
          })),
      )
      .execute()
  }

  let prMetadata: Map<number, ShapedGitHubPullRequest> | null = null

  const rowCache = new Map<number, ParsedRow>()

  let loadRowStmt: SQLite.Statement | null = null

  const getLoadRowStmt = (): SQLite.Statement => {
    if (!loadRowStmt) {
      const rawDb = getTenantRawDb(organizationId)
      loadRowStmt = rawDb.prepare(
        `SELECT commits, reviews, discussions, timeline_items
         FROM github_raw_data
         WHERE repository_id = ? AND pull_request_number = ?`,
      )
    }
    return loadRowStmt
  }

  const preloadAll = (): void => {
    const rawDb = getTenantRawDb(organizationId)
    const rows = rawDb
      .prepare(
        `SELECT pull_request_number, pull_request
         FROM github_raw_data
         WHERE repository_id = ?`,
      )
      .all(repositoryId) as Array<{
      pull_request_number: number
      pull_request: string
    }>

    prMetadata = new Map(
      rows.map((row) => [
        row.pull_request_number,
        JSON.parse(row.pull_request) as ShapedGitHubPullRequest,
      ]),
    )
  }

  const loadRow = async (number: number): Promise<ParsedRow | null> => {
    const cached = rowCache.get(number)
    if (cached) return cached

    if (prMetadata) {
      const pr = prMetadata.get(number)
      if (!pr) return null

      const row = getLoadRowStmt().get(repositoryId, number) as
        | {
            commits: string
            reviews: string
            discussions: string
            timeline_items: string | null
          }
        | undefined
      if (!row) return null

      const parsed: ParsedRow = {
        pullRequest: pr,
        commits: JSON.parse(row.commits) as ShapedGitHubCommit[],
        reviews: JSON.parse(row.reviews) as ShapedGitHubReview[],
        discussions: JSON.parse(row.discussions) as ShapedGitHubReviewComment[],
        timelineItems: row.timeline_items
          ? (JSON.parse(row.timeline_items) as ShapedTimelineItem[])
          : [],
      }
      rowCache.set(number, parsed)
      return parsed
    }

    const row = await db
      .selectFrom('githubRawData')
      .select([
        'pullRequest',
        'commits',
        'reviews',
        'discussions',
        'timelineItems',
      ])
      .where('repositoryId', '=', repositoryId)
      .where('pullRequestNumber', '=', number)
      .executeTakeFirst()
    if (!row) return null
    const parsed: ParsedRow = {
      pullRequest: row.pullRequest as ShapedGitHubPullRequest,
      commits: row.commits as ShapedGitHubCommit[],
      reviews: row.reviews as ShapedGitHubReview[],
      discussions: row.discussions as ShapedGitHubReviewComment[],
      timelineItems: (row.timelineItems as ShapedTimelineItem[] | null) ?? [],
    }
    rowCache.set(number, parsed)
    return parsed
  }

  const commits = async (number: number) => {
    const row = await loadRow(number)
    return row?.commits ?? []
  }

  const reviews = async (number: number) => {
    const row = await loadRow(number)
    return row?.reviews ?? []
  }

  const discussions = async (number: number) => {
    const row = await loadRow(number)
    return row?.discussions ?? []
  }

  const timelineItems = async (
    number: number,
  ): Promise<ShapedTimelineItem[]> => {
    const row = await loadRow(number)
    return row?.timelineItems ?? []
  }

  const pullrequests = async (): Promise<ShapedGitHubPullRequest[]> => {
    if (prMetadata) {
      return [...prMetadata.values()]
    }
    const rows = await db
      .selectFrom('githubRawData')
      .select('pullRequest')
      .where('repositoryId', '=', repositoryId)
      .execute()
    return rows.map((row) => row.pullRequest as ShapedGitHubPullRequest)
  }

  const tags = async (): Promise<ShapedGitHubTag[]> => {
    const row = await db
      .selectFrom('githubRawTags')
      .select('tags')
      .where('repositoryId', '=', repositoryId)
      .executeTakeFirst()
    return row ? (row.tags as ShapedGitHubTag[]) : []
  }

  const tagRanges = async (): Promise<Map<string, TagRangeCommits>> => {
    const rows = await db
      .selectFrom('githubRawTagRanges')
      .select(['baseSha', 'headSha', 'commitShas'])
      .where('repositoryId', '=', repositoryId)
      .execute()
    return new Map(
      rows.map((r) => [
        tagRangeKey(r.baseSha, r.headSha),
        (r.commitShas as string[] | null) ?? 'unusable',
      ]),
    )
  }

  const getScanWatermark = async (): Promise<string | null> => {
    const row = await db
      .selectFrom('repositories')
      .select('scanWatermark')
      .where('id', '=', repositoryId)
      .executeTakeFirst()
    return row?.scanWatermark ?? null
  }

  const setScanWatermark = async (watermark: string): Promise<void> => {
    await db
      .updateTable('repositories')
      .set({ scanWatermark: watermark })
      .where('id', '=', repositoryId)
      .execute()
  }

  return {
    getFetchedAt,
    getFetchedAtByPr,
    savePrData,
    updatePrMetadata,
    saveTags,
    saveTagRange,
    preloadAll,
    getScanWatermark,
    setScanWatermark,
    loader: {
      commits,
      discussions,
      reviews,
      pullrequests,
      tags,
      tagRanges,
      timelineItems,
    },
  }
}
