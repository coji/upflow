import { href, redirect } from 'react-router'
import type { Route } from './+types/index'

/** Releases は Cycle Time の「Until release」に統合した。古いリンク用に転送する */
export const loader = ({ params, url }: Route.LoaderArgs) => {
  const search = new URLSearchParams(url.search)
  search.set('basis', 'release')
  return redirect(
    `${href('/:orgSlug/analysis/cycle-time', { orgSlug: params.orgSlug })}?${search}`,
  )
}
