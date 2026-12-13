import { sql, type SqlBool } from 'kysely'
import { jsonArrayFrom } from 'kysely/helpers/sqlite'
import { calcPagination, escapeLike } from '~/app/libs/db-utils'
import { membershipActiveAt } from '~/app/services/pr-query/team-scope.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

interface ListFilteredGithubUsersArgs {
  organizationId: OrganizationId
  search: string
  isActive?: 0 | 1
  currentPage: number
  pageSize: number
  sortBy?: string
  sortOrder: 'asc' | 'desc'
  /** Each row's `teams` lists the memberships active at this time */
  now: string
}

export const listFilteredGithubUsers = async ({
  organizationId,
  search,
  isActive,
  currentPage,
  pageSize,
  sortBy,
  sortOrder,
  now,
}: ListFilteredGithubUsersArgs) => {
  const tenantDb = getTenantDb(organizationId)

  let query = tenantDb.selectFrom('companyGithubUsers').select((eb) => [
    'companyGithubUsers.login',
    'companyGithubUsers.displayName',
    'companyGithubUsers.type',
    'companyGithubUsers.isActive',
    'companyGithubUsers.lastActivityAt',
    'companyGithubUsers.createdAt',
    jsonArrayFrom(
      eb
        .selectFrom('teamMemberships')
        .innerJoin('teams', 'teams.id', 'teamMemberships.teamId')
        .select(['teams.name as teamName', 'teamMemberships.role'])
        // login is the left operand so its COLLATE NOCASE applies
        .whereRef('teamMemberships.login', '=', 'companyGithubUsers.login')
        .where(membershipActiveAt(sql.val(now)))
        .orderBy('teams.displayOrder')
        .orderBy('teams.name'),
    ).as('teams'),
  ])

  if (search) {
    const pattern = `%${escapeLike(search)}%`
    query = query.where((eb) =>
      eb.or([
        sql<SqlBool>`${sql.ref('companyGithubUsers.login')} LIKE ${pattern} ESCAPE '\\'`,
        sql<SqlBool>`${sql.ref('companyGithubUsers.displayName')} LIKE ${pattern} ESCAPE '\\'`,
      ]),
    )
  }

  if (isActive !== undefined) {
    query = query.where('companyGithubUsers.isActive', '=', isActive)
  }

  let countQuery = tenantDb
    .selectFrom('companyGithubUsers')
    .select((eb) => eb.fn.count<string>('companyGithubUsers.login').as('count'))

  if (search) {
    const pattern = `%${escapeLike(search)}%`
    countQuery = countQuery.where((eb) =>
      eb.or([
        sql<SqlBool>`${sql.ref('companyGithubUsers.login')} LIKE ${pattern} ESCAPE '\\'`,
        sql<SqlBool>`${sql.ref('companyGithubUsers.displayName')} LIKE ${pattern} ESCAPE '\\'`,
      ]),
    )
  }

  if (isActive !== undefined) {
    countQuery = countQuery.where('companyGithubUsers.isActive', '=', isActive)
  }

  const sortFieldMap: Record<string, string> = {
    login: 'companyGithubUsers.login',
    displayName: 'companyGithubUsers.displayName',
    type: 'companyGithubUsers.type',
    isActive: 'companyGithubUsers.isActive',
    lastActivityAt: 'companyGithubUsers.lastActivityAt',
    createdAt: 'companyGithubUsers.createdAt',
  }
  const safeSortBy = sortFieldMap[sortBy ?? ''] ?? sortFieldMap.lastActivityAt

  let sortedQuery = query
  if (safeSortBy === sortFieldMap.lastActivityAt) {
    sortedQuery = sortedQuery.orderBy(
      sql`${sql.ref(safeSortBy)} IS NULL`,
      sortOrder === 'desc' ? 'asc' : 'desc',
    )
  }

  const [rows, countResult] = await Promise.all([
    sortedQuery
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

export type GithubUserRow = Awaited<
  ReturnType<typeof listFilteredGithubUsers>
>['data'][number]
