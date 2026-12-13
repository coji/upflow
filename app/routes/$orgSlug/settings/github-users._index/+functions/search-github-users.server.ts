import {
  getActiveInstallationOptions,
  getIntegration,
} from '~/app/services/github-app/integration-queries.server'
import {
  createOctokit,
  resolveOctokitForInstallation,
} from '~/app/services/github-octokit.server'
import type { OrganizationId } from '~/app/types/organization'

export const searchGithubUsers = async (
  organizationId: OrganizationId,
  query: string,
): Promise<{ login: string; avatarUrl: string }[]> => {
  const integration = await getIntegration(organizationId)
  if (!integration) return []

  const runSearch = async (octokit: ReturnType<typeof createOctokit>) => {
    const { data } = await octokit.rest.search.users({
      q: `${query} in:login`,
      per_page: 8,
    })
    return data.items.map((u) => ({
      login: u.login,
      avatarUrl: u.avatar_url,
    }))
  }

  if (integration.method === 'github_app') {
    const installations = await getActiveInstallationOptions(organizationId)
    for (const installation of installations) {
      try {
        const octokit = resolveOctokitForInstallation(
          installation.installationId,
        )
        return await runSearch(octokit)
      } catch (e) {
        console.warn(
          `[searchGithubUsers] installation ${installation.installationId} failed, trying next`,
          e,
        )
      }
    }
    return []
  }

  if (!integration.privateToken) return []
  try {
    const octokit = createOctokit({
      method: 'token',
      privateToken: integration.privateToken,
    })
    return await runSearch(octokit)
  } catch {
    return []
  }
}
