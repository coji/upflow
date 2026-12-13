import {
  durationPrecision,
  formatDuration,
  formatSignedDuration,
  type DurationUnit,
} from '~/app/libs/format-duration'
import { m } from '~/app/paraglide/messages'
import { DiffBadge } from './diff-badge'
import { StatCard } from '~/app/components/stat-card'
import { formatRate } from '../+functions/format-rate'

interface WeekStats {
  count: number
  median: number | null
  achievementRate: number
}

/**
 * Count, median duration and goal achievement for this week, each compared
 * with the week before.
 */
export function GoalStats({
  stats,
  prev,
  objective,
  unit,
  countLabel,
  medianLabel,
}: {
  stats: WeekStats
  prev: WeekStats
  objective: number
  unit: DurationUnit
  countLabel: string
  medianLabel: string
}) {
  const { count, median, achievementRate } = stats
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      <StatCard value={count} label={countLabel}>
        <DiffBadge
          value={count}
          prevValue={prev.count}
          format={(d) => `${d >= 0 ? '+' : ''}${d}`}
          neutral
        />
      </StatCard>
      <StatCard value={formatDuration(median, unit)} label={medianLabel}>
        {median !== null && (
          <DiffBadge
            value={median}
            prevValue={prev.median}
            format={(d) => formatSignedDuration(d, unit)}
            precision={durationPrecision(unit)}
            invertColor
          />
        )}
      </StatCard>
      <StatCard
        value={formatRate(achievementRate)}
        label={m.throughput_stat_achievement()}
      >
        <DiffBadge
          value={achievementRate}
          prevValue={prev.achievementRate}
          format={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}pt`}
        />
        <div className="text-muted-foreground text-xs text-balance">
          {m.throughput_stat_goal({
            duration: formatDuration(objective, unit),
            count,
          })}
        </div>
      </StatCard>
    </div>
  )
}
