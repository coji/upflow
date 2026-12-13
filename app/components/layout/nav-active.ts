export interface NavLocation {
  pathname: string
  search: string
}

/** How many of the link's query params the location matches, or null. */
function matchScore(location: NavLocation, url: string): number | null {
  const [path, query = ''] = url.split('?')
  if (location.pathname !== path) return null
  const wanted = new URLSearchParams(query)
  const current = new URLSearchParams(location.search)
  for (const [key, value] of wanted) {
    if (current.get(key) !== value) return null
  }
  return [...wanted.keys()].length
}

/**
 * Whether a nav link points at the current page. A link may carry a query
 * (`…/cycle-time?basis=release`): it matches when the path is the same and
 * each of its params has the same value in the location. When several links
 * match, only the one with the most params is lit, so the plain Cycle Time
 * link goes dark on the release view.
 */
export function isNavUrlActive(
  location: NavLocation,
  url: string,
  allUrls: readonly string[],
): boolean {
  const own = matchScore(location, url)
  if (own === null) return false
  return allUrls.every((other) => {
    const score = matchScore(location, other)
    return score === null || score <= own
  })
}
