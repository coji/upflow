import { useRef, useState } from 'react'
import { href, useFetcher, useParams } from 'react-router'
import { ExternalLink } from '~/app/components/external-link'
import { SizeBadge } from '~/app/components/size-badge'
import { Avatar, AvatarFallback, AvatarImage } from '~/app/components/ui/avatar'
import { Badge } from '~/app/components/ui/badge'
import {
  Popover,
  PopoverArrow,
  PopoverContent,
  PopoverTrigger,
} from '~/app/components/ui/popover'
import { Skeleton } from '~/app/components/ui/skeleton'
import { useDurationBasis } from '~/app/hooks/use-duration-basis'
import { useTimezone } from '~/app/hooks/use-timezone'
import dayjs from '~/app/libs/dayjs'
import {
  durationBasisLabel,
  elapsedDays,
  type DurationBasis,
} from '~/app/libs/duration-basis'
import { formatDuration } from '~/app/libs/format-duration'
import { formatPrIdentifier } from '~/app/libs/format-pr'
import type { PRReviewStatus } from '~/app/libs/review-status'
import type { PRPopoverData } from '~/app/services/pr-popover-queries.server'
import { HidePRsByTitleMenu } from './hide-prs-by-title-menu'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

export type PRBlockColorMode = 'size' | 'age'

export interface BlockColor {
  bg: string
  ring: string
  bgFaint: string
  text: string
}

export const SIZE_BLOCK_COLORS: Record<string, BlockColor> = {
  XS: {
    bg: 'bg-slate-400',
    ring: 'ring-slate-400',
    bgFaint: 'bg-slate-400/20',
    text: 'text-slate-700 dark:text-slate-300',
  },
  S: {
    bg: 'bg-emerald-500',
    ring: 'ring-emerald-500',
    bgFaint: 'bg-emerald-500/20',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  M: {
    bg: 'bg-blue-500',
    ring: 'ring-blue-500',
    bgFaint: 'bg-blue-500/20',
    text: 'text-blue-700 dark:text-blue-300',
  },
  L: {
    bg: 'bg-amber-500',
    ring: 'ring-amber-500',
    bgFaint: 'bg-amber-500/20',
    text: 'text-amber-700 dark:text-amber-300',
  },
  XL: {
    bg: 'bg-red-500',
    ring: 'ring-red-500',
    bgFaint: 'bg-red-500/20',
    text: 'text-red-700 dark:text-red-300',
  },
}

export const UNKNOWN_COLOR: BlockColor = {
  bg: 'bg-gray-300 dark:bg-gray-600',
  ring: 'ring-gray-400',
  bgFaint: 'bg-gray-400/20',
  text: 'text-gray-700 dark:text-gray-300',
}

export const AGE_THRESHOLDS = [
  {
    maxDays: 1,
    bg: 'bg-blue-500',
    ring: 'ring-blue-500',
    bgFaint: 'bg-blue-500/20',
    text: 'text-blue-700 dark:text-blue-300',
    label: '< 1d',
    chart: {
      light: 'oklch(0.623 0.214 259.815)',
      dark: 'oklch(0.623 0.214 259.815)',
    },
  },
  {
    maxDays: 3,
    bg: 'bg-emerald-500',
    ring: 'ring-emerald-500',
    bgFaint: 'bg-emerald-500/20',
    text: 'text-emerald-700 dark:text-emerald-300',
    label: '1-3d',
    chart: {
      light: 'oklch(0.696 0.17 162.48)',
      dark: 'oklch(0.696 0.17 162.48)',
    },
  },
  {
    maxDays: 7,
    bg: 'bg-amber-500',
    ring: 'ring-amber-500',
    bgFaint: 'bg-amber-500/20',
    text: 'text-amber-700 dark:text-amber-300',
    label: '3-7d',
    chart: {
      light: 'oklch(0.769 0.188 70.08)',
      dark: 'oklch(0.769 0.188 70.08)',
    },
  },
  {
    maxDays: 14,
    bg: 'bg-red-500',
    ring: 'ring-red-500',
    bgFaint: 'bg-red-500/20',
    text: 'text-red-700 dark:text-red-300',
    label: '7-14d',
    chart: {
      light: 'oklch(0.637 0.237 25.331)',
      dark: 'oklch(0.637 0.237 25.331)',
    },
  },
  {
    maxDays: 30,
    bg: 'bg-purple-500',
    ring: 'ring-purple-500',
    bgFaint: 'bg-purple-500/20',
    text: 'text-purple-700 dark:text-purple-300',
    label: '14-30d',
    chart: {
      light: 'oklch(0.627 0.265 303.9)',
      dark: 'oklch(0.627 0.265 303.9)',
    },
  },
  {
    maxDays: Infinity,
    bg: 'bg-neutral-800 dark:bg-neutral-300',
    ring: 'ring-neutral-800 dark:ring-neutral-300',
    bgFaint: 'bg-neutral-800/20 dark:bg-neutral-300/20',
    text: 'text-neutral-800 dark:text-neutral-300',
    label: '31d+',
    chart: { light: 'oklch(0.269 0 0)', dark: 'oklch(0.87 0 0)' },
  },
] as const

function getSizeColor(complexity: string | null): BlockColor {
  if (!complexity) return UNKNOWN_COLOR
  return SIZE_BLOCK_COLORS[complexity] ?? UNKNOWN_COLOR
}

/** How a PR's age is counted: the org's basis and time zone, and "now". */
export interface AgeOptions {
  basis: DurationBasis
  timezone: string
  /** ISO 8601. Defaults to the current time. */
  now?: string
}

function getAgeThreshold(createdAt: string, options: AgeOptions) {
  const days = elapsedDays(
    createdAt,
    options.now ?? dayjs.utc().toISOString(),
    options.basis,
    options.timezone,
  )
  return (
    AGE_THRESHOLDS.find((t) => days < t.maxDays) ??
    AGE_THRESHOLDS[AGE_THRESHOLDS.length - 1]
  )
}

function getAgeColor(createdAt: string, options: AgeOptions): BlockColor {
  const { bg, ring, bgFaint, text } = getAgeThreshold(createdAt, options)
  return { bg, ring, bgFaint, text }
}

export function getAgeLabel(createdAt: string, options: AgeOptions): string {
  return getAgeThreshold(createdAt, options).label
}

function getBlockColor(
  pr: PRBlockData,
  mode: PRBlockColorMode,
  ageOptions: AgeOptions,
): BlockColor {
  return mode === 'size'
    ? getSizeColor(pr.complexity)
    : getAgeColor(pr.createdAt, ageOptions)
}

export type PRPopoverLoaderData = {
  pr: PRPopoverData | null
  error?: 'not_found' | 'fetch_failed'
}

export interface PRBlockData {
  number: number
  repo: string
  repositoryId: string
  title?: string
  url?: string
  createdAt: string
  complexity: string | null
  reviewStatus?: PRReviewStatus
  isDraft?: boolean
}

interface ReviewStatusShape {
  label: string
  text: string
  shape: string
  legendSwatch: string
  icon?: string
}

export const REVIEW_STATUS_SHAPE: Record<PRReviewStatus, ReviewStatusShape> = {
  'in-review': {
    get label() {
      return m.review_status_in_review()
    },
    text: 'text-muted-foreground',
    shape: 'rounded-full',
    legendSwatch: 'size-3.5 rounded-full bg-gray-400 dark:bg-gray-500',
    icon: undefined,
  },
  unassigned: {
    get label() {
      return m.review_status_unassigned()
    },
    text: 'text-amber-700 dark:text-amber-400',
    shape: 'rounded-full',
    legendSwatch:
      'size-3.5 rounded-full ring-[1.5px] ring-inset ring-gray-400 bg-gray-400/20 dark:ring-gray-500 dark:bg-gray-500/20',
    icon: undefined,
  },
  'approved-awaiting-merge': {
    get label() {
      return m.review_status_approved()
    },
    text: 'text-emerald-700 dark:text-emerald-400',
    shape: 'rounded-full',
    legendSwatch:
      'size-3.5 rounded-full ring-[1.5px] ring-inset ring-gray-400 bg-gray-400/20 dark:ring-gray-500 dark:bg-gray-500/20',
    icon: '✓',
  },
  'changes-pending': {
    get label() {
      return m.review_status_changes()
    },
    text: 'text-amber-700 dark:text-amber-400',
    shape: 'rounded-full',
    legendSwatch:
      'size-3.5 rounded-full ring-[1.5px] ring-inset ring-gray-400 bg-gray-400/20 dark:ring-gray-500 dark:bg-gray-500/20',
    icon: '✗',
  },
}

export const REVIEW_STATE_STYLE: Record<
  string,
  { icon: string; text: string; className: string }
> = {
  APPROVED: {
    icon: '✓',
    get text() {
      return m.review_state_approved()
    },
    className: 'text-emerald-700 dark:text-emerald-400',
  },
  CHANGES_REQUESTED: {
    icon: '✗',
    get text() {
      return m.review_state_changes()
    },
    className: 'text-red-600 dark:text-red-400',
  },
  COMMENTED: {
    icon: '💬',
    get text() {
      return m.review_state_comment()
    },
    className: 'text-muted-foreground',
  },
  REQUESTED: {
    icon: '⏳',
    get text() {
      return m.review_state_requested()
    },
    className: 'text-muted-foreground',
  },
}

function GitHubAvatar({ login, size }: { login: string; size: number }) {
  return (
    <Avatar style={{ width: size, height: size }} className="shrink-0">
      <AvatarImage src={`https://github.com/${login}.png`} alt={login} />
      <AvatarFallback
        className="text-[6px]"
        style={{ width: size, height: size }}
      >
        {login.slice(0, 2)}
      </AvatarFallback>
    </Avatar>
  )
}

function PRPopoverSkeleton() {
  return (
    <div className="flex h-[120px] flex-col justify-center gap-2">
      <Skeleton className="h-3 w-3/4" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-5/6" />
    </div>
  )
}

function PRPopoverDegraded({
  prKey,
  fallback,
}: {
  prKey: { repositoryId: string; number: number }
  fallback?: { title?: string; url?: string; repo?: string; isDraft?: boolean }
}) {
  const linkLabel = fallback?.repo
    ? formatPrIdentifier(fallback.repo, prKey.number)
    : formatPrIdentifier(prKey.repositoryId, prKey.number)
  const linkHref = fallback?.url

  return (
    <div className="space-y-1 text-xs">
      <div className="flex items-center gap-2">
        {linkHref ? (
          <ExternalLink href={linkHref} className="font-medium hover:underline">
            {linkLabel}
          </ExternalLink>
        ) : (
          <span className="font-medium">{linkLabel}</span>
        )}
        {fallback?.isDraft && <DraftBadge />}
        {fallback?.title && (
          <HidePRsByTitleMenu title={fallback.title} className="ml-auto" />
        )}
      </div>
      {fallback?.title && (
        <p className="text-muted-foreground line-clamp-3">{fallback.title}</p>
      )}
    </div>
  )
}

function DraftBadge() {
  return (
    <Badge
      variant="outline"
      className="border-dashed px-1.5 py-0 text-[10px] font-normal text-gray-500 dark:text-gray-400"
    >
      {m.pr_draft()}
    </Badge>
  )
}

export function PRPopoverContent({
  pr,
  reviewState,
}: {
  pr: PRPopoverData
  reviewState?: string
}) {
  const createdAgo = dayjs.utc(pr.createdAt).locale(getLocale()).fromNow()
  const basis = useDurationBasis()
  const timezone = useTimezone()
  const elapsed = m.pr_elapsed({
    duration: formatDuration(
      elapsedDays(pr.createdAt, dayjs.utc().toISOString(), basis, timezone),
    ),
    basis: durationBasisLabel(basis),
  })
  const stateInfo = reviewState ? REVIEW_STATE_STYLE[reviewState] : null
  const statusShape = REVIEW_STATUS_SHAPE[pr.reviewStatus]

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <ExternalLink
          href={pr.url}
          className="text-xs font-medium hover:underline"
        >
          {formatPrIdentifier(pr.repo, pr.number)}
        </ExternalLink>
        {pr.isDraft && <DraftBadge />}
        <SizeBadge
          complexity={pr.complexity}
          className="ml-auto px-1.5 py-0 text-[10px]"
        />
        <HidePRsByTitleMenu title={pr.title} />
      </div>
      <ExternalLink
        href={pr.url}
        className="line-clamp-3 text-xs hover:underline"
      >
        {pr.title}
      </ExternalLink>
      <div
        className="text-muted-foreground truncate font-mono text-[10px]"
        title={`${pr.sourceBranch} → ${pr.targetBranch}`}
      >
        {pr.sourceBranch} → {pr.targetBranch}
      </div>
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
        <span className="inline-flex items-center gap-1">
          <GitHubAvatar login={pr.author} size={14} />
          {pr.authorDisplayName ?? pr.author}
        </span>
        <span>{createdAgo}</span>
        <span className="tabular-nums">{elapsed}</span>
        <Badge
          variant="outline"
          className={`ml-auto border-current px-1.5 py-0 text-[10px] font-normal ${statusShape.text}`}
        >
          {statusShape.label}
        </Badge>
      </div>
      {stateInfo && (
        <div className="space-y-0.5">
          <div className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
            {m.pr_popover_reviews_on_this_day()}
          </div>
          <div className={`text-xs font-medium ${stateInfo.className}`}>
            {stateInfo.icon} {stateInfo.text}
          </div>
        </div>
      )}
      {pr.reviewerStates.length > 0 && (
        <div className="space-y-1 border-t pt-2">
          <div className="text-muted-foreground text-[10px] font-semibold tracking-wide uppercase">
            {m.pr_popover_reviewers()}
          </div>
          <div className="space-y-0.5">
            {pr.reviewerStates.map((r) => {
              const style = REVIEW_STATE_STYLE[r.state]
              const when = r.submittedAt
                ? dayjs.utc(r.submittedAt).locale(getLocale()).fromNow()
                : undefined
              return (
                <div key={r.login} className="flex items-center gap-2 text-xs">
                  <span
                    className={`w-20 shrink-0 whitespace-nowrap ${style.className}`}
                  >
                    {style.icon} {style.text}
                  </span>
                  <GitHubAvatar login={r.login} size={14} />
                  <span className="truncate">{r.displayName}</span>
                  {when && (
                    <span className="text-muted-foreground ml-auto shrink-0">
                      {when}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

const ERROR_MESSAGES = {
  not_found: m.pr_popover_not_found,
  fetch_failed: m.pr_popover_fetch_failed,
} as const

export function PRPopover({
  prKey,
  reviewState,
  fallback,
  note,
  children,
}: {
  prKey: { repositoryId: string; number: number }
  reviewState?: string
  fallback?: { title?: string; url?: string; repo?: string; isDraft?: boolean }
  note?: string
  children: React.ReactElement
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>()
  const fetcher = useFetcher<PRPopoverLoaderData>({
    key: `pr-popover:${orgSlug}:${prKey.repositoryId}:${prKey.number}`,
  })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [side, setSide] = useState<'top' | 'bottom'>('top')

  const resourceHref = orgSlug
    ? href('/:orgSlug/resources/pr-popover/:repositoryId/:number', {
        orgSlug,
        repositoryId: prKey.repositoryId,
        number: String(prKey.number),
      })
    : null

  const renderBody = () => {
    const d = fetcher.data

    if (d?.pr) {
      return <PRPopoverContent pr={d.pr} reviewState={reviewState} />
    }
    if (d?.error) {
      return (
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs">
            {ERROR_MESSAGES[d.error]()}
          </p>
          <PRPopoverDegraded prKey={prKey} fallback={fallback} />
        </div>
      )
    }
    return <PRPopoverSkeleton />
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) return
        const rect = triggerRef.current?.getBoundingClientRect()
        if (rect) {
          setSide(rect.top > window.innerHeight / 2 ? 'top' : 'bottom')
        }
        if (resourceHref && fetcher.state === 'idle') {
          void fetcher.load(resourceHref)
        }
      }}
    >
      <PopoverTrigger ref={triggerRef} render={children} />
      <PopoverContent side={side} sideOffset={12} className="w-72 p-3">
        {note && <p className="text-muted-foreground mb-2 text-xs">{note}</p>}
        {renderBody()}
        <PopoverArrow />
      </PopoverContent>
    </Popover>
  )
}

export function PRBlock({
  pr,
  colorMode = 'size',
  mutedReason,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onClick,
  dataPrKey,
}: {
  pr: PRBlockData
  colorMode?: PRBlockColorMode
  /**
   * Draws the block as a smaller dot in its full color, for a PR that is shown
   * for context but does not belong here. The reason is read out and shown in
   * the popover.
   */
  mutedReason?: string
  onMouseEnter?: (e: React.MouseEvent<HTMLButtonElement>) => void
  onMouseLeave?: () => void
  onFocus?: () => void
  onBlur?: () => void
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void
  dataPrKey?: string
}) {
  const ageOptions = { basis: useDurationBasis(), timezone: useTimezone() }
  const {
    bg,
    ring,
    bgFaint,
    text: blockTextColor,
  } = getBlockColor(pr, colorMode, ageOptions)
  const statusShape = pr.reviewStatus
    ? REVIEW_STATUS_SHAPE[pr.reviewStatus]
    : undefined
  const shape = statusShape?.shape ?? 'rounded-full'
  const prId = formatPrIdentifier(pr.repo, pr.number)
  const baseAriaLabel = statusShape
    ? pr.isDraft
      ? m.pr_aria_status_draft({ pr: prId, status: statusShape.label })
      : m.pr_aria_status({ pr: prId, status: statusShape.label })
    : pr.isDraft
      ? m.pr_aria_draft({ pr: prId })
      : prId
  const notedLabel = mutedReason
    ? m.pr_aria_with_note({ label: baseAriaLabel, note: mutedReason })
    : baseAriaLabel
  const ariaLabel = m.pr_aria_details({
    label: notedLabel,
    title: pr.title ?? '',
    age: getAgeLabel(pr.createdAt, ageOptions),
    size: pr.complexity ?? '?',
  })
  const isHollow =
    pr.reviewStatus === 'unassigned' ||
    pr.reviewStatus === 'approved-awaiting-merge' ||
    pr.reviewStatus === 'changes-pending'
  const fillClass = isHollow ? `ring-[2px] ring-inset ${ring} ${bgFaint}` : bg
  const opacityClass = pr.isDraft ? 'opacity-75' : ''
  const isSmall = mutedReason !== undefined

  return (
    <PRPopover
      prKey={{ repositoryId: pr.repositoryId, number: pr.number }}
      fallback={{
        title: pr.title,
        url: pr.url,
        repo: pr.repo,
        isDraft: pr.isDraft,
      }}
      note={mutedReason}
    >
      <button
        type="button"
        data-pr-key={dataPrKey}
        className={`relative flex size-4 shrink-0 items-center justify-center transition-[transform,opacity] before:absolute before:content-[''] hover:scale-150 focus-visible:scale-150 motion-reduce:transition-none pointer-coarse:m-1 pointer-coarse:before:-inset-1 ${shape} ${isSmall ? '' : fillClass} ${opacityClass}`}
        aria-label={ariaLabel}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onFocus={onFocus}
        onBlur={onBlur}
        onClick={onClick}
      >
        {isSmall && (
          <span
            aria-hidden="true"
            className={`size-2.5 ${shape} ${fillClass}`}
          />
        )}
        {!isSmall && statusShape?.icon && (
          <span
            className={`text-[8px] leading-none font-bold ${blockTextColor}`}
          >
            {statusShape.icon}
          </span>
        )}
        {!isSmall && pr.isDraft && (
          <span
            aria-hidden="true"
            className="absolute -top-[3px] -right-[3px] flex size-[10px] items-center justify-center rounded-full bg-gray-600 text-[7px] font-bold text-white dark:bg-gray-400 dark:text-gray-900"
          >
            D
          </span>
        )}
      </button>
    </PRPopover>
  )
}
