import { nanoid } from 'nanoid'
import { githubApiUrl } from '~/app/libs/github-api.server'
import {
  bindCompanyGithubUserId,
  findActiveCompanyGithubUser,
} from '~/app/services/company-github-user-match.server'
import { db } from '~/app/services/db.server'
import { decryptOauthToken } from '~/app/services/oauth-token.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'

export async function linkGithubUserToCompanyUsers(
  userId: string,
): Promise<void> {
  const githubAccount = await db
    .selectFrom('accounts')
    .select(['accessToken'])
    .where('userId', '=', userId)
    .where('providerId', '=', 'github')
    .executeTakeFirst()

  if (!githubAccount?.accessToken) {
    return
  }

  const accessToken = await decryptOauthToken(githubAccount.accessToken)
  const res = await fetch(githubApiUrl('/user'), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'upflow',
      Accept: 'application/vnd.github+json',
    },
    signal: AbortSignal.timeout(5_000),
  })

  if (!res.ok) {
    return
  }

  const profile = (await res.json()) as { id: number; login: string }
  if (!profile.id || !profile.login) {
    return
  }

  const orgs = await db.selectFrom('organizations').select(['id']).execute()

  for (const { id: orgId } of orgs) {
    try {
      const tenantDb = getTenantDb(orgId as OrganizationId)
      const match = await findActiveCompanyGithubUser(tenantDb, profile)

      if (!match) {
        continue
      }

      await bindCompanyGithubUserId(tenantDb, match.login, profile.id)

      await tenantDb
        .updateTable('companyGithubUsers')
        .set({ userId })
        .where('login', '=', match.login)
        .where('userId', 'is', null)
        .execute()

      const inserted = await db
        .insertInto('members')
        .values({
          id: nanoid(),
          organizationId: orgId,
          userId,
          role: 'member',
          createdAt: new Date().toISOString(),
        })
        .onConflict((oc) =>
          oc.columns(['organizationId', 'userId']).doNothing(),
        )
        .executeTakeFirst()

      if (inserted.numInsertedOrUpdatedRows === 1n) {
        console.info(
          `[GitHub linking] Auto-added user ${userId} to org ${orgId}`,
        )
      }
    } catch (error) {
      console.warn(`[GitHub linking] Failed to process org ${orgId}:`, error)
    }
  }
}
