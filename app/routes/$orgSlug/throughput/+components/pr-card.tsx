import { AuthorBadge } from '~/app/components/author-badge'
import { ExternalLink } from '~/app/components/external-link'
import { SizeBadgePopover } from '~/app/components/size-badge-popover'
import { Badge } from '~/app/components/ui'
import { formatDuration } from '~/app/libs/format-duration'
import { HidePRsByTitleMenu } from '~/app/routes/$orgSlug/+components/hide-prs-by-title-menu'
import { m } from '~/app/paraglide/messages'

export interface PrCardData {
  title: string
  url: string
  author: string
  authorDisplayName: string | null
  repo: string
  repositoryId: string
  number: number
  complexity: string | null
  complexityReason: string | null
  riskAreas: string | null
  correctedComplexity: string | null
  reason: string | null
  feedbackBy?: string | null
  feedbackByLogin?: string | null
  feedbackAt?: string | null
}

/**
 * One PR as a card, for phones where the table's columns do not fit.
 * Shows what the table's key columns say: title, who, where, size, and
 * the page's one duration.
 */
export function PrCard({
  pr,
  orgSlug,
  isAdmin,
  durationLabel,
  duration,
  overGoal = false,
}: {
  pr: PrCardData
  orgSlug: string
  isAdmin: boolean
  durationLabel: string
  duration: number | null
  overGoal?: boolean
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <ExternalLink
          href={pr.url}
          className="min-w-0 flex-1 text-sm font-medium text-pretty text-blue-700 hover:underline dark:text-blue-400"
        >
          {pr.title}
        </ExternalLink>
        {isAdmin && <HidePRsByTitleMenu title={pr.title} />}
      </div>
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <AuthorBadge login={pr.author} displayName={pr.authorDisplayName} />
        <span className="tabular-nums">
          {pr.repo} #{pr.number}
        </span>
        <SizeBadgePopover
          orgSlug={orgSlug}
          complexity={pr.complexity}
          complexityReason={pr.complexityReason}
          riskAreas={pr.riskAreas}
          correctedComplexity={pr.correctedComplexity}
          reason={pr.reason}
          feedbackBy={pr.feedbackBy}
          feedbackByLogin={pr.feedbackByLogin}
          feedbackAt={pr.feedbackAt}
          repositoryId={pr.repositoryId}
          number={pr.number}
        />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{durationLabel}</span>
        <span className="font-medium tabular-nums">
          {formatDuration(duration)}
        </span>
        {overGoal && <Badge variant="destructive">{m.badge_over_goal()}</Badge>}
      </div>
    </div>
  )
}
