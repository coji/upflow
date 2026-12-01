export type GithubAccountLike = {
  installationId: number
  githubOrg: string
  githubAccountType: string | null
}

export type GithubAccountKind = 'personal' | 'organization' | 'unknown'

export const getAccountKind = (link: GithubAccountLike): GithubAccountKind => {
  if (link.githubAccountType === 'User') return 'personal'
  if (link.githubAccountType === 'Organization') return 'organization'
  return 'unknown'
}

export const isPersonalAccount = (link: GithubAccountLike): boolean =>
  getAccountKind(link) === 'personal'

export const formatGithubAccountLabel = (link: GithubAccountLike): string =>
  getAccountKind(link) === 'personal' ? `@${link.githubOrg}` : link.githubOrg

export const buildInstallationSettingsUrl = (
  link: GithubAccountLike,
): string | null => {
  const kind = getAccountKind(link)
  if (kind === 'personal') {
    return `https://github.com/settings/installations/${link.installationId}`
  }
  if (kind === 'organization') {
    return `https://github.com/organizations/${encodeURIComponent(link.githubOrg)}/settings/installations`
  }
  return null
}

export const isRepositoryBroken = (
  repo: { githubInstallationId: number | null },
  integrationMethod: 'token' | 'github_app' | null,
): boolean =>
  integrationMethod === 'github_app' && repo.githubInstallationId === null
