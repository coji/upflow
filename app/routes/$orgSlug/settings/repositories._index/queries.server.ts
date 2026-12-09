import { sql, type SqlBool } from 'kysely'
import { calcPagination, escapeLike } from '~/app/libs/db-utils'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

interface ListFilteredRepositoriesArgs {
  organizationId: OrganizationId
  repo: string
  teamId?: string
  currentPage: number
  pageSize: number
  sortBy?: string
  sortOrder: 'asc' | 'desc'
}

export const listFilteredRepositories = async ({
  organizationId,
  repo,
  teamId,
  currentPage,
  pageSize,
  sortBy,
  sortOrder,
}: ListFilteredRepositoriesArgs) => {
  const tenantDb = getTenantDb(organizationId)
  let query = tenantDb
    .selectFrom('repositories')
    .leftJoin('teams', 'repositories.teamId', 'teams.id')
    .selectAll('repositories')
    .select((eb) => {
      // The list shows the first stream in display order and how many there are.
      const firstStream = eb
        .selectFrom('releaseStreams')
        .whereRef('releaseStreams.repositoryId', '=', 'repositories.id')
        .orderBy('releaseStreams.displayOrder')
        .orderBy('releaseStreams.name')
        .limit(1)
      return [
        'teams.name as teamName',
        firstStream
          .select('releaseStreams.detectionMethod')
          .as('releaseDetectionMethod'),
        firstStream
          .select('releaseStreams.detectionKey')
          .as('releaseDetectionKey'),
        eb
          .selectFrom('releaseStreams')
          .whereRef('releaseStreams.repositoryId', '=', 'repositories.id')
          .select((sub) => sub.fn.countAll<number>().as('count'))
          .as('releaseStreamCount'),
      ]
    })

  if (repo) {
    const pattern = `%${escapeLike(repo)}%`
    query = query.where((eb) =>
      eb.or([
        sql<SqlBool>`repositories.owner LIKE ${pattern} ESCAPE '\\'`,
        sql<SqlBool>`repositories.repo LIKE ${pattern} ESCAPE '\\'`,
      ]),
    )
  }

  if (teamId) {
    query = query.where('repositories.teamId', '=', teamId)
  }

  let countQuery = tenantDb
    .selectFrom('repositories')
    .select((eb) => eb.fn.count<string>('repositories.id').as('count'))

  if (repo) {
    const pattern = `%${escapeLike(repo)}%`
    countQuery = countQuery.where((eb) =>
      eb.or([
        sql<SqlBool>`repositories.owner LIKE ${pattern} ESCAPE '\\'`,
        sql<SqlBool>`repositories.repo LIKE ${pattern} ESCAPE '\\'`,
      ]),
    )
  }

  if (teamId) {
    countQuery = countQuery.where('teamId', '=', teamId)
  }

  const sortFieldMap: Record<string, string> = {
    repo: 'repositories.repo',
    owner: 'repositories.owner',
    teamName: 'teams.name',
    createdAt: 'repositories.createdAt',
  }
  const safeSortBy = sortFieldMap[sortBy ?? ''] ?? sortFieldMap.createdAt

  const [rows, countResult] = await Promise.all([
    query
      .orderBy(sql.ref(safeSortBy), sortOrder)
      .limit(pageSize)
      .offset((currentPage - 1) * pageSize)
      .execute(),
    countQuery.executeTakeFirst(),
  ])

  return {
    data: rows,
    pagination: calcPagination(
      Number(countResult?.count ?? 0),
      currentPage,
      pageSize,
    ),
  }
}

export type RepositoryRow = Awaited<
  ReturnType<typeof listFilteredRepositories>
>['data'][number]
