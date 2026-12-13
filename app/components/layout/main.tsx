import type React from 'react'
import { MAIN_CONTENT_ID } from '~/app/components/layout/skip-link'
import { cn } from '~/app/libs/utils'

interface MainProps extends React.ComponentPropsWithRef<'main'> {
  fixed?: boolean
}

export const Main = ({ fixed, className, ...props }: MainProps) => {
  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className={cn(
        'px-4 pt-0 pb-2',
        fixed && 'flex grow flex-col overflow-hidden',
        className,
      )}
      {...props}
    />
  )
}

Main.displayName = 'Main'
