import type React from 'react'
import { MAIN_CONTENT_ID, SkipLink } from '~/app/components/layout/skip-link'

interface AppLayoutProps {
  header?: React.ReactNode
  children: React.ReactNode
  breadcrumbs?: React.ReactNode
}
const AppLayout = ({ header, breadcrumbs, children }: AppLayoutProps) => {
  return (
    <div
      className={`grid min-h-screen ${
        header ? 'grid-rows-[auto_1fr]' : 'grid-rows-[1fr_auto]'
      }`}
    >
      <SkipLink />
      {header}

      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="bg-background flex flex-col overflow-auto py-4"
      >
        <div className="flex flex-1 flex-col px-4 md:px-6">
          {breadcrumbs}
          <div className="flex-1">{children}</div>
        </div>
      </main>
    </div>
  )
}
AppLayout.displayName = 'AppLayout'
export { AppLayout }
