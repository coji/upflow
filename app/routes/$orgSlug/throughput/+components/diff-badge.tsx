import { cn } from '~/app/libs/utils'

export function DiffBadge({
  value,
  prevValue,
  format = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`,
  invertColor = false,
  precision = 0.1,
}: {
  value: number
  prevValue: number | null
  format?: (diff: number) => string
  invertColor?: boolean
  precision?: number
}) {
  if (prevValue === null) return null
  const steps = 1 / precision
  const diff = Math.round((value - prevValue) * steps) / steps
  if (diff === 0) return null
  const isPositive = invertColor ? diff < 0 : diff > 0
  return (
    <span
      className={cn(
        'text-xs font-medium',
        isPositive
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
      )}
    >
      {format(diff)}
    </span>
  )
}
