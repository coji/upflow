import type React from 'react'
import { cn } from '~/app/libs/utils'

/**
 * The one stat card: a centered metric over a Graphite label, in a hairline
 * border with no fill. `children` holds the change against the previous
 * period, or a short note.
 */
export function StatCard({
  value,
  label,
  title,
  children,
}: {
  value: React.ReactNode
  label: string
  /** Full text of a value that may be cut short (a repository name). */
  title?: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg border px-2 py-3 text-center sm:p-4">
      <div
        className={cn(
          'max-w-full text-2xl font-bold whitespace-nowrap tabular-nums sm:text-3xl',
          title !== undefined && 'truncate',
        )}
        title={title}
      >
        {value}
      </div>
      <div className="text-muted-foreground text-xs text-balance sm:text-sm">
        {label}
      </div>
      {children}
    </div>
  )
}
