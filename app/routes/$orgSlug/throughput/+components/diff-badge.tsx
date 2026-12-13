import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'

/**
 * Change against the previous week, in the same grammar as Cycle Time's KPI
 * cards: an arrow, the signed value, and green/red only where up or down is
 * good or bad. A count (`neutral`) is not good or bad by itself, so it stays grey.
 */
export function DiffBadge({
  value,
  prevValue,
  format = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`,
  invertColor = false,
  neutral = false,
  precision = 0.1,
}: {
  value: number
  prevValue: number | null
  format?: (diff: number) => string
  invertColor?: boolean
  neutral?: boolean
  precision?: number
}) {
  if (prevValue === null) return null
  const steps = 1 / precision
  const diff = Math.round((value - prevValue) * steps) / steps
  if (diff === 0) return null
  const isGood = invertColor ? diff < 0 : diff > 0
  const Icon = diff > 0 ? ArrowUpIcon : ArrowDownIcon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-medium tabular-nums',
        neutral
          ? 'text-muted-foreground'
          : isGood
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-red-700 dark:text-red-400',
      )}
      title={m.throughput_vs_prev_week()}
    >
      <Icon aria-hidden className="size-3" />
      {format(diff)}
      <span className="sr-only"> {m.throughput_vs_prev_week()}</span>
    </span>
  )
}
