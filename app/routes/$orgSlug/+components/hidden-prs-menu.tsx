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

export function HiddenPrsMenu({
  summary,
  isAdmin,
}: {
  summary: HiddenPrSummary
  isAdmin: boolean
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()

  const rows = visibleReasons(summary)
  if (rows.length === 0) {
    return null
  }

  const label =
    summary.hiddenCount > 0
      ? m.hidden_prs_count({ count: summary.hiddenCount })
      : m.hidden_prs_none()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 tabular-nums"
          aria-label={m.hidden_prs_button_label({ label })}
        >
          <ListFilterIcon size={14} />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>{m.hidden_prs_on_this_page()}</DropdownMenuLabel>
        {rows.map(({ reason, active, count }) => (
          <DropdownMenuCheckboxItem
            key={reason}
            checked={active}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(checked) => {
              setSearchParams(
                (prev) => setReasonHidden(prev, reason, checked === true),
                { replace: true },
              )
            }}
          >
            <span>{HIDDEN_PR_REASON_LABELS[reason]()}</span>
            <span
              className={`ml-auto tabular-nums ${count === 0 ? 'text-muted-foreground/60' : 'text-muted-foreground'}`}
            >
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
          <DropdownMenuItem asChild>
            <Link to={href('/:orgSlug/settings/pr-filters', { orgSlug })}>
              {m.hidden_prs_manage_filters()}
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
