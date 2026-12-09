import { AppError } from '~/app/libs/app-error'
import { db } from '~/app/services/db.server'
import type { OrganizationId } from '~/app/types/organization'
import { m } from '~/app/paraglide/messages'

const githubAppLinkColumns = [
  'organizationId',
  'installationId',
  'githubAccountId',
  'githubAccountType',
  'githubOrg',
  'appRepositorySelection',
  'suspendedAt',
  'membershipInitializedAt',
] as const

export const getIntegration = async (organizationId: OrganizationId) => {
  return await db
    .selectFrom('integrations')
    .selectAll()
    .where('organizationId', '=', organizationId)
    .executeTakeFirst()
}

export const getGithubAppLinks = async (organizationId: OrganizationId) => {
  return await db
    .selectFrom('githubAppLinks')
    .select(githubAppLinkColumns)
    .where('organizationId', '=', organizationId)
    .where('deletedAt', 'is', null)
    .orderBy('createdAt', 'asc')
    .execute()
}

export const getGithubAppLinkByInstallationId = async (
  installationId: number,
) => {
  return (
    (await db
      .selectFrom('githubAppLinks')
      .select([...githubAppLinkColumns, 'deletedAt'])
      .where('installationId', '=', installationId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst()) ?? null
  )
}

export type ActiveInstallationOption = {
  installationId: number
  githubOrg: string
  githubAccountType: string | null
  appRepositorySelection: 'all' | 'selected'
}

export const getActiveInstallationOptions = async (
  organizationId: OrganizationId,
): Promise<ActiveInstallationOption[]> => {
  const links = await getGithubAppLinks(organizationId)
  return links
    .filter((l) => l.suspendedAt === null)
    .map((l) => ({
      installationId: l.installationId,
      githubOrg: l.githubOrg,
      githubAccountType: l.githubAccountType,
      appRepositorySelection: l.appRepositorySelection,
    }))
}

export const assertInstallationBelongsToOrg = async (
  organizationId: OrganizationId,
  installationId: number,
): Promise<void> => {
  const link = await db
    .selectFrom('githubAppLinks')
    .select(['suspendedAt', 'deletedAt'])
    .where('organizationId', '=', organizationId)
    .where('installationId', '=', installationId)
    .executeTakeFirst()

  if (!link) {
    throw new AppError((o) =>
      m.int_installation_not_in_org({ id: String(installationId) }, o),
    )
  }
  if (link.deletedAt !== null) {
    throw new AppError((o) =>
      m.int_installation_disconnected({ id: String(installationId) }, o),
    )
  }
  if (link.suspendedAt !== null) {
    throw new AppError((o) =>
      m.int_installation_suspended({ id: String(installationId) }, o),
    )
  }
}
