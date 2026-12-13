import { ListFilterIcon } from 'lucide-react'
import { Link, href, useParams, useSearchParams } from 'react-router'
import { Button } from '~/app/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/app/components/ui/dropdown-menu'
import {
  HIDDEN_PR_REASON_LABELS,
  type HiddenPrReason,
  type HiddenPrSummary,
} from '~/app/libs/hidden-prs'
import { OPTIONAL_PR_TYPES, type OptionalPrType } from '~/app/libs/pr-type'
import {
  parseIncludedPrTypes,
  setIncludedPrTypes,
} from '~/app/libs/pr-type-filter'
import { m } from '~/app/paraglide/messages'

const isOptionalPrType = (reason: HiddenPrReason): reason is OptionalPrType =>
  (OPTIONAL_PR_TYPES as readonly string[]).includes(reason)

export function setReasonHidden(
  params: URLSearchParams,
  reason: HiddenPrReason,
  hidden: boolean,
): URLSearchParams {
  if (isOptionalPrType(reason)) {
    const included = parseIncludedPrTypes(params)
    return setIncludedPrTypes(
      params,
      hidden ? included.filter((t) => t !== reason) : [...included, reason],
    )
  }
  if (reason === 'draft') {
    if (hidden) params.set('hideDrafts', '1')
    else params.delete('hideDrafts')
    return params
  }
  if (hidden) params.delete('showFiltered')
  else params.set('showFiltered', '1')
  return params
}

const DEFAULT_HIDDEN: Record<HiddenPrReason, boolean> = {
  release: true,
  'template-merge': true,
  dependency: true,
  draft: false,
  filter: true,
}

export const visibleReasons = (summary: HiddenPrSummary) =>
  summary.reasons.filter(
    (r) =>
      !isOptionalPrType(r.reason) ||
      r.count > 0 ||
      r.active !== DEFAULT_HIDDEN[r.reason],
  )

/**
 * How the menu's button shows. The menu says what is hidden and undoes it,
 * so it is a labelled button while some PR is hidden or a reason is off its
 * default (the viewer showed something and needs the way back). With nothing
 * hidden it would only claim "No PRs hidden": it shrinks to its icon while
 * there is still something to hide (drafts), and is gone otherwise.
 */
export function hiddenPrsMenuTrigger(
  summary: HiddenPrSummary,
): 'labelled' | 'icon' | 'none' {
  const rows = visibleReasons(summary)
  if (
    summary.hiddenCount > 0 ||
    rows.some((r) => r.active !== DEFAULT_HIDDEN[r.reason])
  ) {
    return 'labelled'
  }
  return rows.some((r) => r.count > 0) ? 'icon' : 'none'
}

export function HiddenPrsMenu({
  summary,
  isAdmin,
}: {
  summary: HiddenPrSummary
  isAdmin: boolean
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()

  const trigger = hiddenPrsMenuTrigger(summary)
  if (trigger === 'none') return null
  const rows = visibleReasons(summary)

  const label =
    summary.hiddenCount > 0
      ? m.hidden_prs_count({ count: summary.hiddenCount })
      : m.hidden_prs_none()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            size={trigger === 'icon' ? 'icon' : 'sm'}
            variant="outline"
            className={
              trigger === 'icon' ? 'size-8' : 'h-8 gap-1.5 tabular-nums'
            }
            aria-label={m.hidden_prs_button_label({ label })}
            title={trigger === 'icon' ? label : undefined}
          />
        }
      >
        <ListFilterIcon size={14} />
        {trigger === 'labelled' && label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>{m.hidden_prs_on_this_page()}</DropdownMenuLabel>
        {rows.map(({ reason, active, count }) => (
          <DropdownMenuCheckboxItem
            key={reason}
            checked={active}
            onCheckedChange={(checked) => {
              setSearchParams(
                (prev) => setReasonHidden(prev, reason, checked === true),
                { replace: true },
              )
            }}
          >
            <span>{HIDDEN_PR_REASON_LABELS[reason]()}</span>
            <span className="text-muted-foreground ml-auto tabular-nums">
              {count}
            </span>
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={summary.hiddenCount === 0}
          onSelect={() => {
            setSearchParams(
              (prev) =>
                summary.reasons.reduce(
                  (params, { reason }) =>
                    setReasonHidden(params, reason, false),
                  prev,
                ),
              { replace: true },
            )
          }}
        >
          {m.hidden_prs_show_all()}
        </DropdownMenuItem>
        {isAdmin && orgSlug != null && (
          <DropdownMenuItem
            render={
              <Link to={href('/:orgSlug/settings/pr-filters', { orgSlug })} />
            }
          >
            {m.hidden_prs_manage_filters()}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
