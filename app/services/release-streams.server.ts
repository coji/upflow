import type { Kysely, Selectable } from 'kysely'
import { nanoid } from 'nanoid'
import type { TenantDB } from '~/app/services/tenant-db.server'

export type ReleaseStream = Selectable<TenantDB.ReleaseStreams>

export type ReleaseDetection = Pick<
  ReleaseStream,
  'detectionMethod' | 'detectionKey'
>

export const DEFAULT_RELEASE_STREAM_NAME = 'default'

/**
 * repo のリリース判定に使う default ストリームを返す。
 * ストリームごとの判定 (#328) が入るまでは、repo ごとにこの 1 本だけを使う。
 */
export function findDefaultReleaseStream<T extends Pick<ReleaseStream, 'name'>>(
  streams: readonly T[],
): T | null {
  return streams.find((s) => s.name === DEFAULT_RELEASE_STREAM_NAME) ?? null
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
