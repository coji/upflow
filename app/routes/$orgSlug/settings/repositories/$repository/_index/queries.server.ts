import { sql, type SqlBool } from 'kysely'
import { calcPagination, escapeLike } from '~/app/libs/db-utils'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

/**
 * One page of a repository's PRs, newest first. `query` matches a PR number
 * (`123` or `#123`), or part of the title or the author's login.
 */
export const listPullRequests = async ({
  organizationId,
  repositoryId,
  query,
  currentPage,
  pageSize,
}: {
  organizationId: OrganizationId
  repositoryId: string
  query: string
  currentPage: number
  pageSize: number
}) => {
  const tenantDb = getTenantDb(organizationId)
  const trimmed = query.trim()
  const number = /^#?\d+$/.test(trimmed)
    ? Number(trimmed.replace('#', ''))
    : null
  const pattern = `%${escapeLike(trimmed)}%`
  const contains = (column: 'pullRequests.title' | 'pullRequests.author') =>
    sql<SqlBool>`${sql.ref(column)} LIKE ${pattern} ESCAPE '\\'`

  const base = tenantDb
    .selectFrom('pullRequests')
    .where('repositoryId', '=', repositoryId)
    .$if(trimmed !== '', (qb) =>
      qb.where((eb) =>
        eb.or([
          ...(number !== null ? [eb('number', '=', number)] : []),
          contains('pullRequests.title'),
          contains('pullRequests.author'),
        ]),
      ),
    )

  const { count } = await base
    .select((eb) => eb.fn.countAll<number>().as('count'))
    .executeTakeFirstOrThrow()
  const pagination = calcPagination(Number(count), currentPage, pageSize)

  const pulls = await base
    .select(['number', 'state', 'author', 'title'])
    .orderBy('number', 'desc')
    .limit(pagination.pageSize)
    .offset((pagination.currentPage - 1) * pagination.pageSize)
    .execute()

  return { pulls, pagination }
}
