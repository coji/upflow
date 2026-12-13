import { m } from '~/app/paraglide/messages'

export const MAIN_CONTENT_ID = 'main-content'

/** First stop for keyboard users: jumps past the sidebar and header to the page's <main>. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      // padding and border only while focused: sr-only zeroes them, and a later px-* would win and leave a 26x18 hit box
      className="bg-background text-foreground sr-only rounded-md text-sm font-medium shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-100 focus:border focus:px-3 focus:py-2"
    >
      {m.nav_skip_to_main()}
    </a>
  )
}
