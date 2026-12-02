import { clearOrgCache } from '~/app/services/cache.server'
import { db } from '~/app/services/db.server'
import { logGithubAppLinkEvent } from '~/app/services/github-app-link-events.server'
import { createAppOctokit } from '~/app/services/github-octokit.server'
import type { OrganizationId } from '~/app/types/organization'

function tryDeleteGithubInstallations(installationIds: number[]) {
  if (installationIds.length === 0) return
  try {
    const appOctokit = createAppOctokit()
    void Promise.allSettled(
      installationIds.map((id) =>
        appOctokit.rest.apps
          .deleteInstallation({ installation_id: id })
          .catch((e) =>
            console.warn(
              `[tryDeleteGithubInstallations] Failed to delete installation ${id}:`,
              e,
            ),
          ),
      ),
    )
  } catch (e) {
    console.warn(
      '[tryDeleteGithubInstallations] Failed to initialize GitHub App client:',
      e,
    )
  }
}

export async function disconnectGithubAppLink(
  organizationId: OrganizationId,
  installationId: number,
) {
  const now = new Date().toISOString()

  await db.transaction().execute(async (trx) => {
    const updateResult = await trx
      .updateTable('githubAppLinks')
      .set({ deletedAt: now, updatedAt: now })
      .where('organizationId', '=', organizationId)
      .where('installationId', '=', installationId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst()

    if (updateResult.numUpdatedRows === 0n) return

    const remaining = await trx
      .selectFrom('githubAppLinks')
      .select('installationId')
      .where('organizationId', '=', organizationId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst()

    const revertedToToken = !remaining
    if (revertedToToken) {
      await trx
        .updateTable('integrations')
        .set({ method: 'token', updatedAt: now })
        .where('organizationId', '=', organizationId)
        .execute()
    }

    await logGithubAppLinkEvent(
      {
        organizationId,
        installationId,
        eventType: 'link_deleted',
        source: 'user_disconnect',
        status: 'success',
        details: { revertedToToken },
      },
      trx,
    )
  })

  clearOrgCache(organizationId)
  tryDeleteGithubInstallations([installationId])
}

export async function revertGithubAppToToken(organizationId: OrganizationId) {
  const now = new Date().toISOString()

  const links = await db.transaction().execute(async (trx) => {
    const rows = await trx
      .selectFrom('githubAppLinks')
      .select('installationId')
      .where('organizationId', '=', organizationId)
      .where('deletedAt', 'is', null)
      .execute()

    if (rows.length > 0) {
      await trx
        .updateTable('githubAppLinks')
        .set({ deletedAt: now, updatedAt: now })
        .where('organizationId', '=', organizationId)
        .where('deletedAt', 'is', null)
        .execute()
    }

    await trx
      .updateTable('integrations')
      .set({ method: 'token', updatedAt: now })
      .where('organizationId', '=', organizationId)
      .execute()

    for (const link of rows) {
      await logGithubAppLinkEvent(
        {
          organizationId,
          installationId: link.installationId,
          eventType: 'link_deleted',
          source: 'user_disconnect',
          status: 'success',
          details: { revertedToToken: true },
        },
        trx,
      )
    }

    return rows
  })

  clearOrgCache(organizationId)
  tryDeleteGithubInstallations(links.map((l) => l.installationId))
}
