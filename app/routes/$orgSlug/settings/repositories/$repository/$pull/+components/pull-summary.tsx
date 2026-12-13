import { ArrowRightIcon, ExternalLinkIcon } from 'lucide-react'
import { ExternalLink } from '~/app/components/external-link'
import { Badge, HStack } from '~/app/components/ui'
import { useTimezone } from '~/app/hooks/use-timezone'
import dayjs from '~/app/libs/dayjs'
import { formatDuration } from '~/app/libs/format-duration'
import { m } from '~/app/paraglide/messages'
import type {
  PullRequestReviews,
  PullRequests,
} from '~/app/services/tenant-type'

const STATE_LABEL = {
  open: m.pr_state_open,
  merged: m.pr_state_merged,
  closed: m.pr_state_closed,
} as const

const REVIEW_STATE_LABEL: Record<PullRequestReviews['state'], () => string> = {
  APPROVED: m.review_state_approved,
  CHANGES_REQUESTED: m.review_state_changes,
  COMMENTED: m.review_state_comment,
  DISMISSED: m.review_state_dismissed,
}

type Pull = Pick<
  PullRequests,
  | 'number'
  | 'title'
  | 'url'
  | 'state'
  | 'author'
  | 'sourceBranch'
  | 'targetBranch'
  | 'pullRequestCreatedAt'
  | 'firstCommittedAt'
  | 'firstReviewedAt'
  | 'mergedAt'
  | 'releasedAt'
  | 'codingTime'
  | 'pickupTime'
  | 'reviewTime'
  | 'deployTime'
  | 'totalTime'
  | 'additions'
  | 'deletions'
  | 'changedFiles'
  | 'complexity'
> & { isDraft: number }

interface Review {
  id: string
  reviewer: string
  state: PullRequestReviews['state']
  submittedAt: string
}

interface RequestedReviewer {
  reviewer: string
  requestedAt: string | null
}

/** The PR heading: state, number, title, author and branches */
export function PullHeader({ pull }: { pull: Pull }) {
  return (
    <div className="space-y-2">
      <HStack className="flex-wrap gap-2 text-sm">
        <Badge variant="outline">{STATE_LABEL[pull.state]()}</Badge>
        {pull.isDraft === 1 && (
          <Badge variant="secondary">{m.pr_draft()}</Badge>
        )}
        <span className="text-muted-foreground tabular-nums">
          #{pull.number}
        </span>
        <span className="text-muted-foreground">{pull.author}</span>
      </HStack>
      <h2
        className="text-lg font-semibold"
        style={{ overflowWrap: 'anywhere' }}
      >
        {pull.title}
      </h2>
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="inline-flex min-w-0 items-center gap-1 font-mono text-xs">
          <span className="sr-only">{m.common_branch()}: </span>
          <span className="truncate">{pull.sourceBranch}</span>
          <ArrowRightIcon aria-hidden className="size-3 shrink-0" />
          <span className="truncate">{pull.targetBranch}</span>
        </span>
        <ExternalLink
          href={pull.url}
          className="hover:text-foreground inline-flex items-center gap-1 underline-offset-2 hover:underline"
        >
          {m.repos_open_on_github({ name: `#${pull.number}` })}
          <ExternalLinkIcon aria-hidden className="size-3.5" />
        </ExternalLink>
      </div>
    </div>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function Fields({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * What Upflow stored for the PR, in words and the org's time zone, so an org
 * admin can check a number on the dashboard without reading raw JSON.
 */
export function PullSummary({
  pull,
  reviews,
  requestedReviewers,
}: {
  pull: Pull
  reviews: Review[]
  requestedReviewers: RequestedReviewer[]
}) {
  const timezone = useTimezone()
  const at = (value: string | null) =>
    value ? dayjs.utc(value).tz(timezone).format('YYYY-MM-DD HH:mm') : '—'
  const sortedReviews = [...reviews].sort((a, b) =>
    a.submittedAt.localeCompare(b.submittedAt),
  )

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Section title={m.pull_dates_title()}>
        <Fields
          items={[
            { label: m.col_first_commit(), value: at(pull.firstCommittedAt) },
            { label: m.col_pr_created(), value: at(pull.pullRequestCreatedAt) },
            { label: m.col_first_review(), value: at(pull.firstReviewedAt) },
            { label: m.col_merged(), value: at(pull.mergedAt) },
            { label: m.col_released(), value: at(pull.releasedAt) },
          ]}
        />
      </Section>

      <Section title={m.pull_cycle_time_title()}>
        <Fields
          items={[
            {
              label: m.pull_coding_time(),
              value: formatDuration(pull.codingTime),
            },
            {
              label: m.pull_pickup_time(),
              value: formatDuration(pull.pickupTime),
            },
            {
              label: m.pull_review_time(),
              value: formatDuration(pull.reviewTime),
            },
            {
              label: m.col_deploy_time(),
              value: formatDuration(pull.deployTime),
            },
            {
              label: m.pull_total_time(),
              value: formatDuration(pull.totalTime),
            },
          ]}
        />
      </Section>

      <Section title={m.pull_size_title()}>
        <Fields
          items={[
            { label: m.col_size(), value: pull.complexity ?? '—' },
            {
              label: m.pull_diff_label(),
              value:
                pull.changedFiles == null
                  ? '—'
                  : m.pull_diff_stat({
                      files: pull.changedFiles,
                      additions: pull.additions ?? 0,
                      deletions: pull.deletions ?? 0,
                    }),
            },
          ]}
        />
      </Section>

      <Section title={m.pull_reviews_title()}>
        {sortedReviews.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {m.pull_reviews_none()}
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {sortedReviews.map((review) => (
              <li key={review.id} className="flex flex-wrap gap-x-2">
                <span className="text-muted-foreground tabular-nums">
                  {at(review.submittedAt)}
                </span>
                <span>{review.reviewer}</span>
                <span className="text-muted-foreground">
                  {REVIEW_STATE_LABEL[review.state]?.() ?? review.state}
                </span>
              </li>
            ))}
          </ul>
        )}
        {requestedReviewers.length > 0 && (
          <p className="text-muted-foreground text-sm">
            {m.pull_requested_reviewers({
              reviewers: requestedReviewers.map((r) => r.reviewer).join(', '),
            })}
          </p>
        )}
      </Section>
    </div>
  )
}
