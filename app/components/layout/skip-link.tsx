import { m } from '~/app/paraglide/messages'

export const MAIN_CONTENT_ID = 'main-content'

/** キーボードで最初に Tab を押すと出る、サイドバーを飛ばして本文へ移るリンク */
export const SkipLink = () => (
  <a
    href={`#${MAIN_CONTENT_ID}`}
    className="bg-primary text-primary-foreground focus-visible:ring-ring/50 sr-only z-50 rounded-md text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-3 focus:py-2 focus-visible:ring-3 focus-visible:outline-hidden"
  >
    {m.nav_skip_to_main()}
  </a>
)
