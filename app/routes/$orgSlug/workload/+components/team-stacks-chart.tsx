import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, href, useParams, useSearchParams } from 'react-router'
import { Avatar, AvatarFallback, AvatarImage } from '~/app/components/ui/avatar'
import { ToggleGroup, ToggleGroupItem } from '~/app/components/ui/toggle-group'
import dayjs from '~/app/libs/dayjs'
import { PR_SIZE_LABELS, PR_SIZE_RANK } from '~/app/libs/pr-classify'
import {
  REVIEW_STATUS_PRIORITY,
  type PRReviewStatus,
} from '~/app/libs/review-status'
import {
  AGE_THRESHOLDS,
  PRBlock as PRBlockBase,
  REVIEW_STATUS_SHAPE,
  SIZE_BLOCK_COLORS,
  UNKNOWN_COLOR,
  type PRBlockColorMode as ColorMode,
} from '~/app/routes/$orgSlug/+components/pr-block'
import { teamRoleLabel, type TeamRole } from '~/app/libs/team-roles'
import type {
  OutsideReviewerStack,
  ReviewerStack,
  StackPR,
  TeamStacksData,
} from '~/app/routes/$orgSlug/workload/+functions/aggregate-stacks'
import { m } from '~/app/paraglide/messages'

function getAgeDays(pr: StackPR): number {
  return dayjs().diff(dayjs.utc(pr.createdAt), 'day', true)
}

interface HoveredInfo {
  prKey: string
  author: string
}

const HoveredContext = createContext<HoveredInfo | null>(null)
const SetHoveredContext = createContext<(info: HoveredInfo | null) => void>(
  () => {},
)
interface SelectedInfo {
  prKey: string
  author: string
}
const SelectedContext = createContext<SelectedInfo | null>(null)
const SetSelectedContext = createContext<
  (
    e: React.MouseEvent<HTMLButtonElement>,
    prKey: string,
    author: string,
  ) => void
>(() => {})
const ColorModeContext = createContext<ColorMode>('age')

/** This team's PRs first, then other teams' (shown smaller), each by status */
function sortPRs(prs: StackPR[], mode: ColorMode): StackPR[] {
  return [...prs].sort((a, b) => {
    const oa = a.otherTeamNames ? 1 : 0
    const ob = b.otherTeamNames ? 1 : 0
    if (oa !== ob) return oa - ob
    const pa = REVIEW_STATUS_PRIORITY[a.reviewStatus ?? 'in-review'] ?? 3
    const pb = REVIEW_STATUS_PRIORITY[b.reviewStatus ?? 'in-review'] ?? 3
    if (pa !== pb) return pa - pb
    if (mode === 'size') {
      const ai = PR_SIZE_RANK[a.complexity ?? ''] ?? -1
      const bi = PR_SIZE_RANK[b.complexity ?? ''] ?? -1
      return bi - ai
    }
    return getAgeDays(b) - getAgeDays(a)
  })
}

const SelectedSourceColumnContext = createContext<HTMLElement | null>(null)

function useScrollIntoColumn(
  ref: React.RefObject<HTMLDivElement | null>,
  active: boolean,
  selection: SelectedInfo | null,
) {
  const sourceColumn = useContext(SelectedSourceColumnContext)

  useEffect(() => {
    const row = ref.current
    if (!active || !row) return
    const container = row.closest('.overflow-y-auto') as HTMLElement | null
    if (!container) return
    if (sourceColumn === container) return
    const rafId = requestAnimationFrame(() => {
      const cRect = container.getBoundingClientRect()
      const rRect = row.getBoundingClientRect()
      if (rRect.top < cRect.top) {
        container.scrollBy({
          top: rRect.top - cRect.top - 4,
          behavior: 'smooth',
        })
      } else if (rRect.bottom > cRect.bottom) {
        container.scrollBy({
          top: rRect.bottom - cRect.bottom + 4,
          behavior: 'smooth',
        })
      }
    })
    return () => cancelAnimationFrame(rafId)
  }, [ref, active, sourceColumn, selection])
}

/** Roles worth a label next to the name; a plain member needs none */
const LABELED_ROLES: ReadonlySet<TeamRole> = new Set(['leader', 'observer'])

function MemberLink({
  login,
  displayName,
  role,
}: {
  login: string
  displayName: string
  role?: TeamRole
}) {
  const { orgSlug } = useParams()
  const [searchParams] = useSearchParams()
  if (!orgSlug) throw new Error('MemberLink requires orgSlug param')
  const query = searchParams.toString()
  const basePath = href('/:orgSlug/workload/:login', { orgSlug, login })
  const linkTo = query ? `${basePath}?${query}` : basePath
  return (
    <Link
      to={linkTo}
      className="flex w-28 shrink-0 items-center gap-2 hover:underline lg:w-36"
      title={displayName}
    >
      <Avatar className="size-6">
        <AvatarImage src={`https://github.com/${login}.png`} alt={login} />
        <AvatarFallback className="text-[8px]">
          {login.slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <span className="min-w-0">
        <span className="block truncate text-sm">{displayName}</span>
        {role && LABELED_ROLES.has(role) && (
          <span className="text-muted-foreground block text-[10px] leading-tight">
            {teamRoleLabel(role)}
          </span>
        )}
      </span>
    </Link>
  )
}

function StackRow({
  stack,
  personalLimit,
  otherTeamCount = 0,
}: {
  stack: ReviewerStack
  /** Omitted for a row that shows only part of the person's load */
  personalLimit?: number
  otherTeamCount?: number
}) {
  const colorMode = useContext(ColorModeContext)
  const hovered = useContext(HoveredContext)
  const selected = useContext(SelectedContext)
  const isOver = personalLimit !== undefined && stack.prs.length > personalLimit
  const sortedPRs = useMemo(
    () => sortPRs(stack.prs, colorMode),
    [stack.prs, colorMode],
  )

  const rowRef = useRef<HTMLDivElement>(null)

  const isRelated =
    hovered !== null &&
    (stack.login === hovered.author ||
      stack.prs.some((p) => `${p.repo}:${p.number}` === hovered.prKey))

  const isSelectedRelated =
    selected !== null &&
    (stack.login === selected.author ||
      stack.prs.some((p) => `${p.repo}:${p.number}` === selected.prKey))

  useScrollIntoColumn(rowRef, isSelectedRelated, selected)

  return (
    <div
      ref={rowRef}
      className={`flex items-center gap-3 py-1.5 transition-colors ${isRelated ? 'bg-accent rounded' : ''}`}
    >
      <MemberLink
        login={stack.login}
        displayName={stack.displayName}
        role={stack.role}
      />

      <span
        className={`w-8 shrink-0 text-right text-sm tabular-nums ${isOver ? 'font-bold text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}
      >
        {stack.prs.length}
      </span>
      {/* Red says "over the limit" visually; this says it to a screen reader */}
      {isOver && (
        <span className="sr-only">
          {m.workload_over_limit_sr({ limit: personalLimit })}
        </span>
      )}

      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
        {sortedPRs.map((pr, i) => (
          <PRBlock
            key={`${pr.repo}:${pr.number}`}
            pr={pr}
            showLimitLine={isOver && i === personalLimit}
            startsOtherTeams={
              pr.otherTeamNames !== undefined &&
              (i === 0 || sortedPRs[i - 1].otherTeamNames === undefined)
            }
          />
        ))}
        {otherTeamCount > 0 && (
          <span className="text-muted-foreground ml-1 text-xs">
            {m.workload_other_team_count({ count: otherTeamCount })}
          </span>
        )}
      </div>
    </div>
  )
}

function otherTeamNote(pr: StackPR): string | undefined {
  if (!pr.otherTeamNames) return undefined
  return pr.otherTeamNames.length > 0
    ? m.workload_other_team_pr_named({ teams: pr.otherTeamNames.join(', ') })
    : m.workload_other_team_pr()
}

const PRBlock = memo(function PRBlock({
  pr,
  showLimitLine,
  startsOtherTeams = false,
}: {
  pr: StackPR
  showLimitLine: boolean
  /** Leaves a gap between this team's PRs and other teams' */
  startsOtherTeams?: boolean
}) {
  const colorMode = useContext(ColorModeContext)
  const setHovered = useContext(SetHoveredContext)
  const setSelected = useContext(SetSelectedContext)
  const prKey = `${pr.repo}:${pr.number}`

  return (
    <>
      {showLimitLine && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={m.workload_legend_limit()}
          className="mx-0.5 h-5 w-px shrink-0 border-l-2 border-dashed border-red-400"
        />
      )}
      {startsOtherTeams && (
        <span aria-hidden="true" className="w-1.5 shrink-0" />
      )}
      <PRBlockBase
        pr={{
          number: pr.number,
          repositoryId: pr.repositoryId,
          repo: pr.repo,
          title: pr.title,
          url: pr.url,
          createdAt: pr.createdAt,
          complexity: pr.complexity,
          reviewStatus: pr.reviewStatus,
          isDraft: pr.isDraft,
        }}
        colorMode={colorMode}
        mutedReason={otherTeamNote(pr)}
        dataPrKey={prKey}
        onMouseEnter={() => setHovered({ prKey, author: pr.author })}
        onMouseLeave={() => setHovered(null)}
        onFocus={() => setHovered({ prKey, author: pr.author })}
        onBlur={() => setHovered(null)}
        onClick={(e) => setSelected(e, prKey, pr.author)}
      />
    </>
  )
})

interface BucketConfig {
  key: PRReviewStatus
  label: string
  prs: StackPR[]
  labelColor: string
  pillBg: string
}

function StackColumn({
  title,
  stacks,
  personalLimit,
  outsideStacks = [],
  buckets,
}: {
  title: string
  stacks: ReviewerStack[]
  personalLimit: number
  outsideStacks?: OutsideReviewerStack[]
  buckets?: BucketConfig[]
}) {
  const activeBuckets = buckets?.filter((b) => b.prs.length > 0) ?? []
  const hasBuckets = activeBuckets.length > 0

  if (stacks.length === 0 && outsideStacks.length === 0 && !hasBuckets) {
    return (
      <div>
        <h2 className="text-muted-foreground mb-2 text-sm font-medium">
          {title}
        </h2>
        <p className="text-muted-foreground text-xs">{m.workload_no_data()}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <h2 className="text-muted-foreground mb-2 text-sm font-medium">
        {title}
      </h2>
      <div
        className="divide-y overflow-y-auto"
        style={{ maxHeight: 'calc(100vh - 320px)' }}
      >
        {/* Named only when outside reviewers follow, so the two groups read apart */}
        {outsideStacks.length > 0 && stacks.length > 0 && (
          <h3 className="text-muted-foreground pb-1 text-xs font-medium">
            {m.workload_team_people()}
          </h3>
        )}
        {stacks.map((stack) => (
          <StackRow
            key={stack.login}
            stack={stack}
            personalLimit={personalLimit}
          />
        ))}
        {activeBuckets.map((bucket) => (
          <BucketRow
            key={bucket.key}
            label={bucket.label}
            prs={bucket.prs}
            labelColor={bucket.labelColor}
            pillBg={bucket.pillBg}
          />
        ))}
        {outsideStacks.length > 0 && (
          <div className="space-y-1 pt-3 pb-1">
            <h3 className="text-muted-foreground text-xs font-medium">
              {m.workload_outside_reviewers()}
            </h3>
            <p className="text-muted-foreground text-xs">
              {m.workload_outside_reviewers_note()}
            </p>
          </div>
        )}
        {outsideStacks.map((stack) => (
          <StackRow
            key={stack.login}
            stack={stack}
            otherTeamCount={stack.otherTeamCount}
          />
        ))}
      </div>
    </div>
  )
}

function BucketRow({
  label,
  prs,
  labelColor,
  pillBg,
}: {
  label: string
  prs: StackPR[]
  labelColor: string
  pillBg: string
}) {
  const colorMode = useContext(ColorModeContext)
  const hovered = useContext(HoveredContext)
  const selected = useContext(SelectedContext)
  const sortedPRs = useMemo(() => sortPRs(prs, colorMode), [prs, colorMode])
  const rowRef = useRef<HTMLDivElement>(null)

  const isRelated =
    hovered !== null &&
    prs.some((p) => `${p.repo}:${p.number}` === hovered.prKey)

  const isSelectedRelated =
    selected !== null &&
    prs.some((p) => `${p.repo}:${p.number}` === selected.prKey)

  useScrollIntoColumn(rowRef, isSelectedRelated, selected)

  return (
    <div
      ref={rowRef}
      className={`mt-2 pt-1 transition-colors ${isRelated ? 'bg-accent rounded' : ''}`}
    >
      <div className="flex items-center gap-3 py-1.5">
        <span
          className={`inline-flex w-28 shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-xs font-medium ${pillBg} ${labelColor}`}
        >
          {label}
          <span className="text-muted-foreground ml-1 tabular-nums">
            {prs.length}
          </span>
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
          {sortedPRs.map((pr) => (
            <PRBlock
              key={`${pr.repo}:${pr.number}`}
              pr={pr}
              showLimitLine={false}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

const SHAPE_LEGEND_ENTRIES = [
  REVIEW_STATUS_SHAPE['in-review'],
  REVIEW_STATUS_SHAPE['approved-awaiting-merge'],
  REVIEW_STATUS_SHAPE['changes-pending'],
  REVIEW_STATUS_SHAPE.unassigned,
]

function Legend({
  mode,
  showOtherTeam,
}: {
  mode: ColorMode
  showOtherTeam: boolean
}) {
  // Two groups (color scale, then shapes) that wrap as whole groups
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-1 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {mode === 'size' ? (
          <>
            {PR_SIZE_LABELS.map((label) => (
              <div
                key={label}
                className="flex items-center gap-1 whitespace-nowrap"
              >
                <div
                  className={`size-3 rounded-sm ${SIZE_BLOCK_COLORS[label].bg}`}
                />
                <span className="text-muted-foreground">{label}</span>
              </div>
            ))}
            <div className="flex items-center gap-1 whitespace-nowrap">
              <div className={`size-3 rounded-sm ${UNKNOWN_COLOR.bg}`} />
              <span className="text-muted-foreground">?</span>
            </div>
          </>
        ) : (
          AGE_THRESHOLDS.map((t) => (
            <div
              key={t.label}
              className="flex items-center gap-1 whitespace-nowrap"
            >
              <div className={`size-3 rounded-sm ${t.bg}`} />
              <span className="text-muted-foreground">{t.label}</span>
            </div>
          ))
        )}
        <div className="flex items-center gap-1 whitespace-nowrap">
          <div className="h-4 w-px border-l-2 border-dashed border-red-400" />
          <span className="text-muted-foreground">
            {m.workload_legend_limit()}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {SHAPE_LEGEND_ENTRIES.map((entry) => (
          <div
            key={entry.label}
            className="flex items-center gap-1 whitespace-nowrap"
          >
            <div
              className={`flex items-center justify-center ${entry.legendSwatch}`}
            >
              {entry.icon && (
                <span className="text-[7px] leading-none font-bold text-gray-500 dark:text-gray-400">
                  {entry.icon}
                </span>
              )}
            </div>
            <span className="text-muted-foreground">{entry.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1 whitespace-nowrap">
          <div className="relative size-3.5 rounded-full bg-gray-400 opacity-75 dark:bg-gray-500">
            <span className="absolute -top-[2px] -right-[2px] flex size-2.5 items-center justify-center rounded-full bg-gray-500 text-[6px] font-bold text-white dark:bg-gray-400 dark:text-gray-900">
              D
            </span>
          </div>
          <span className="text-muted-foreground">{m.pr_draft()}</span>
        </div>
        {showOtherTeam && (
          <div className="flex items-center gap-1 whitespace-nowrap">
            {/* Same size as the dot drawn for another team's PR; color still means age */}
            <div className="flex size-3.5 items-center justify-center">
              <div className="size-2.5 rounded-full bg-gray-400 dark:bg-gray-500" />
            </div>
            <span className="text-muted-foreground">
              {m.workload_other_team_pr()}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export function TeamStacksChart({ data }: { data: TeamStacksData }) {
  const {
    authorStacks,
    reviewerStacks,
    outsideReviewerStacks,
    unassignedPRs,
    approvedAwaitingMergePRs,
    changesPendingPRs,
    personalLimit,
  } = data
  const reviewQueueBuckets: BucketConfig[] = [
    {
      key: 'approved-awaiting-merge',
      label: m.review_status_approved(),
      prs: approvedAwaitingMergePRs,
      labelColor: 'text-emerald-700 dark:text-emerald-400',
      pillBg: 'bg-emerald-100 dark:bg-emerald-950',
    },
    {
      key: 'changes-pending',
      label: m.review_status_changes(),
      prs: changesPendingPRs,
      labelColor: 'text-amber-700 dark:text-amber-400',
      pillBg: 'bg-amber-50 dark:bg-amber-950/50',
    },
    {
      key: 'unassigned',
      label: m.review_status_unassigned(),
      prs: unassignedPRs,
      labelColor: 'text-amber-700 dark:text-amber-400',
      pillBg: 'bg-amber-100 dark:bg-amber-950',
    },
  ]
  const hasOtherTeamPRs = reviewerStacks.some((stack) =>
    stack.prs.some((pr) => pr.otherTeamNames),
  )
  const [searchParams, setSearchParams] = useSearchParams()
  const colorMode: ColorMode =
    searchParams.get('view') === 'size' ? 'size' : 'age'
  const setColorMode = (mode: ColorMode) => {
    setSearchParams((prev) => {
      if (mode === 'age') {
        prev.delete('view')
      } else {
        prev.set('view', mode)
      }
      return prev
    })
  }
  const [hovered, setHovered] = useState<HoveredInfo | null>(null)
  const [selected, setSelected] = useState<SelectedInfo | null>(null)
  const [selectedSourceColumn, setSelectedSourceColumn] =
    useState<HTMLElement | null>(null)

  const gridRef = useRef<HTMLDivElement>(null)
  const prevMatches = useRef<Element[]>([])

  const handleHover = useCallback((info: HoveredInfo | null) => {
    setHovered(info)

    const grid = gridRef.current
    if (!grid) return

    for (const el of prevMatches.current) {
      el.classList.remove('pr-match')
    }
    prevMatches.current = []

    if (info) {
      grid.classList.add('pr-hovering')
      const matches = grid.querySelectorAll(`[data-pr-key="${info.prKey}"]`)
      for (const el of matches) {
        el.classList.add('pr-match')
      }
      prevMatches.current = Array.from(matches)
    } else {
      grid.classList.remove('pr-hovering')
    }
  }, [])

  const handleSelect = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>, prKey: string, author: string) => {
      const sourceCol = e.currentTarget.closest(
        '.overflow-y-auto',
      ) as HTMLElement | null
      setSelectedSourceColumn(sourceCol)
      setSelected({ prKey, author })
    },
    [],
  )

  return (
    <SetHoveredContext value={handleHover}>
      <HoveredContext value={hovered}>
        <SetSelectedContext value={handleSelect}>
          <SelectedContext value={selected}>
            <ColorModeContext value={colorMode}>
              <SelectedSourceColumnContext value={selectedSourceColumn}>
                <div className="space-y-4">
                  <div
                    ref={gridRef}
                    className="grid gap-8 md:grid-cols-2 [&.pr-hovering_.pr-match:not(:hover)]:scale-125 [&.pr-hovering_button:not(.pr-match):not(:hover)]:opacity-15"
                  >
                    <StackColumn
                      title={m.workload_authored_open()}
                      stacks={authorStacks}
                      personalLimit={personalLimit}
                    />
                    <StackColumn
                      title={m.workload_review_queue_pending()}
                      stacks={reviewerStacks}
                      personalLimit={personalLimit}
                      outsideStacks={outsideReviewerStacks}
                      buckets={reviewQueueBuckets}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-3">
                      <ToggleGroup
                        type="single"
                        value={colorMode}
                        onValueChange={(v) => {
                          if (v) setColorMode(v as ColorMode)
                        }}
                        size="sm"
                        className="bg-muted shrink-0 rounded-lg p-0.5"
                      >
                        <ToggleGroupItem
                          value="age"
                          className="data-[state=on]:bg-background rounded-md data-[state=on]:shadow-sm"
                        >
                          {m.workload_color_age()}
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="size"
                          className="data-[state=on]:bg-background rounded-md data-[state=on]:shadow-sm"
                        >
                          {m.workload_color_size()}
                        </ToggleGroupItem>
                      </ToggleGroup>
                      <Legend
                        mode={colorMode}
                        showOtherTeam={hasOtherTeamPRs}
                      />
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {m.workload_legend_note({ limit: personalLimit })}
                    </p>
                  </div>
                </div>
              </SelectedSourceColumnContext>
            </ColorModeContext>
          </SelectedContext>
        </SetSelectedContext>
      </HoveredContext>
    </SetHoveredContext>
  )
}
