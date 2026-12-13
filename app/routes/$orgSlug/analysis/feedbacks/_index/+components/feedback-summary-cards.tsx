import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { StatCard } from '~/app/components/stat-card'
import type { FeedbackSummary } from '../+functions/queries.server'
import { m } from '~/app/paraglide/messages'

export function FeedbackSummaryCards({
  summary,
}: {
  summary: FeedbackSummary
}) {
  const total = summary.upgrades + summary.downgrades
  const upgradePercent =
    total > 0 ? Math.round((summary.upgrades / total) * 100) : 0
  const downgradePercent = total > 0 ? 100 - upgradePercent : 0
  const topRepository = summary.topRepositories[0]

  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
      <StatCard value={summary.totalCount} label={m.fb_feedbacks()} />
      <StatCard
        value={
          total > 0 ? (
            <span className="inline-flex items-center gap-1">
              <ArrowUpIcon aria-hidden className="size-5" />
              {upgradePercent}%
              <span className="text-muted-foreground font-normal">/</span>
              <ArrowDownIcon aria-hidden className="size-5" />
              {downgradePercent}%
            </span>
          ) : (
            '—'
          )
        }
        label={m.fb_upgrade_downgrade()}
      />
      <StatCard
        value={
          summary.topPattern
            ? `${summary.topPattern.pattern} (${summary.topPattern.count})`
            : '—'
        }
        label={m.fb_most_frequent()}
      />
      <StatCard
        value={
          topRepository ? `${topRepository.repo} (${topRepository.count})` : '—'
        }
        title={topRepository ? topRepository.repo : undefined}
        label={m.fb_most_corrections()}
      />
    </div>
  )
}
