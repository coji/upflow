export type RepositoryTab = 'pulls' | 'streams' | 'settings'

/**
 * Which repository tab a path belongs to. A PR's detail page
 * (`<base>/<number>`) belongs to the PR list.
 */
export function getActiveRepositoryTab(
  pathname: string,
  base: string,
): RepositoryTab | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === base) return 'pulls'
  if (!path.startsWith(`${base}/`)) return null
  const segment = path.slice(base.length + 1).split('/')[0]
  if (segment === 'streams') return 'streams'
  if (segment === 'settings') return 'settings'
  return 'pulls'
}
