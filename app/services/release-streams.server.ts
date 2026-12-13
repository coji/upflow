import { type JoinBuilder, type Kysely, type Selectable, sql } from 'kysely'
import { nanoid } from 'nanoid'
import type { TenantDB } from '~/app/services/tenant-db.server'

export type ReleaseStream = Selectable<TenantDB.ReleaseStreams>

export type ReleaseDetection = Pick<
  ReleaseStream,
  'detectionMethod' | 'detectionKey'
>

export const DEFAULT_RELEASE_STREAM_NAME = 'default'

export const joinChosenReleaseStream =
  (releaseStreamId: string | null) =>
  (
    join: JoinBuilder<
      TenantDB.DB,
      'pullRequests' | 'pullRequestReleaseStreams'
    >,
  ) => {
    const samePullRequest = join
      .onRef(
        'pullRequestReleaseStreams.repositoryId',
        '=',
        'pullRequests.repositoryId',
      )
      .onRef(
        'pullRequestReleaseStreams.pullRequestNumber',
        '=',
        'pullRequests.number',
      )
    return releaseStreamId === null
      ? samePullRequest.on(sql<boolean>`false`)
      : samePullRequest.on(
          'pullRequestReleaseStreams.releaseStreamId',
          '=',
          releaseStreamId,
        )
  }

export async function listReleaseStreamsByRepository(
  tenantDb: Kysely<TenantDB.DB>,
): Promise<Map<string, ReleaseStream[]>> {
  const rows = await tenantDb
    .selectFrom('releaseStreams')
    .selectAll()
    .orderBy('repositoryId')
    .orderBy('displayOrder')
    .orderBy('name')
    .execute()
  return Map.groupBy(rows, (r) => r.repositoryId)
}

export async function getDefaultReleaseStream(
  tenantDb: Kysely<TenantDB.DB>,
  repositoryId: string,
): Promise<ReleaseStream | null> {
  const row = await tenantDb
    .selectFrom('releaseStreams')
    .selectAll()
    .where('repositoryId', '=', repositoryId)
    .where('name', '=', DEFAULT_RELEASE_STREAM_NAME)
    .executeTakeFirst()
  return row ?? null
}

/**
 * repo の default ストリームの判定方法を書き込む。無ければ作る。
 * repositoryId はサーバー側で所有を確かめた値だけを渡すこと。
 */
export async function upsertDefaultReleaseStream(
  tenantDb: Kysely<TenantDB.DB>,
  repositoryId: string,
  detection: ReleaseDetection,
): Promise<void> {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  await tenantDb
    .insertInto('releaseStreams')
    .values({
      id: nanoid(),
      repositoryId,
      name: DEFAULT_RELEASE_STREAM_NAME,
      detectionMethod: detection.detectionMethod,
      detectionKey: detection.detectionKey,
      pathFilter: null,
      displayOrder: 0,
      createdAt: now,
      updatedAt: now,
    })
    .onConflict((oc) =>
      oc.columns(['repositoryId', 'name']).doUpdateSet((eb) => ({
        detectionMethod: eb.ref('excluded.detectionMethod'),
        detectionKey: eb.ref('excluded.detectionKey'),
        updatedAt: eb.ref('excluded.updatedAt'),
      })),
    )
    .execute()
}

/**
 * マージ済みでまだリリース時刻が決まっていない PR。PR 全体か、属するストリームのどれかが未リリースのもの。
 * 新しいタグやリリースブランチへのマージが来ても PR 自体は更新されないので、分析のたびに見直す。
 */
export async function listPendingReleasePrNumbers(
  tenantDb: Kysely<TenantDB.DB>,
  repositoryId: string,
): Promise<Set<number>> {
  const [unreleased, pendingStreams] = await Promise.all([
    tenantDb
      .selectFrom('pullRequests')
      .select('number')
      .where('repositoryId', '=', repositoryId)
      .where('mergedAt', 'is not', null)
      .where('releasedAt', 'is', null)
      .execute(),
    tenantDb
      .selectFrom('pullRequestReleaseStreams')
      .select('pullRequestNumber')
      .where('repositoryId', '=', repositoryId)
      .where('releasedAt', 'is', null)
      .execute(),
  ])
  return new Set([
    ...unreleased.map((r) => r.number),
    ...pendingStreams.map((r) => r.pullRequestNumber),
  ])
}

export interface ReleaseStreamFilterOption {
  id: string
  repositoryId: string
  owner: string
  repo: string
  name: string
}

/**
 * ダッシュボードの「リリースの流れ」の選択肢。流れが 2 つ以上ある repository の流れだけを返す
 * (1 つなら PR 全体のリリース時刻と同じなので、選ぶ意味がない)。
 */
export async function listReleaseStreamFilterOptions(
  tenantDb: Kysely<TenantDB.DB>,
  repositoryId?: string | null,
): Promise<ReleaseStreamFilterOption[]> {
  return await tenantDb
    .selectFrom('releaseStreams')
    .innerJoin('repositories', 'repositories.id', 'releaseStreams.repositoryId')
    .select([
      'releaseStreams.id',
      'releaseStreams.repositoryId',
      'repositories.owner',
      'repositories.repo',
      'releaseStreams.name',
    ])
    .$if(repositoryId != null, (qb) =>
      qb.where('releaseStreams.repositoryId', '=', repositoryId as string),
    )
    .where((eb) =>
      eb(
        eb
          .selectFrom('releaseStreams as siblings')
          .whereRef('siblings.repositoryId', '=', 'releaseStreams.repositoryId')
          .select((sub) => sub.fn.countAll<number>().as('n')),
        '>',
        1,
      ),
    )
    .orderBy('repositories.owner')
    .orderBy('repositories.repo')
    .orderBy('releaseStreams.displayOrder')
    .orderBy('releaseStreams.name')
    .execute()
}
