import { flexRender, useTable } from '@tanstack/react-table'
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link, href, useParams, useSearchParams } from 'react-router'
import { appTableFeatures } from '~/app/components/table-features'
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import { Stack } from '~/app/components/ui/stack'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { calcSinceDate } from '~/app/libs/date-utils'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadHiddenPrSummary,
  loadPrFilterState,
} from '~/app/services/pr-title-filter/filter-state.server'
import {
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { DataTablePagination } from './+components/data-table-pagination'
import { createFeedbackColumns } from './+components/feedback-columns'
import { FeedbackSummaryCards } from './+components/feedback-summary-cards'
import {
  countFeedbacks,
  getFeedbackSummary,
  listFilteredFeedbacks,
} from './+functions/queries.server'
import { useDataTableState } from './+hooks/use-data-table-state'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'
import { periodLabel } from '~/app/libs/period-label'

export const handle = {
  breadcrumb: () => ({
    label: 'Feedbacks',
  }),
}

const PERIOD_OPTIONS = [
  { value: '1', months: 1 },
  { value: '3', months: 3 },
  { value: '6', months: 6 },
  { value: '12', months: 12 },
  { value: 'all', months: 'all' },
] as const

const VALID_PERIODS = [1, 3, 6, 12]

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const timezone = context.get(timezoneContext)

  const teamParam = context.get(teamContext) ?? undefined
  const periodParam = url.searchParams.get('period')
  const periodMonths =
    periodParam === 'all'
      ? 'all'
      : VALID_PERIODS.includes(Number(periodParam))
        ? Number(periodParam)
        : 1

  const sinceDate = calcSinceDate(periodMonths, timezone)

  const page = Number(url.searchParams.get('page') || '1')
  const perPage = Number(url.searchParams.get('per_page') || '20')
  const sortBy = url.searchParams.get('sort_by') || undefined
  const sortOrder =
    (url.searchParams.get('sort_order') as 'asc' | 'desc') || 'desc'

  const filter = await loadPrFilterState(url, organization.id)

  const [feedbackResult, summary, hiddenPrs] = await Promise.all([
    listFilteredFeedbacks({
      organizationId: organization.id,
      teamId: teamParam,
      sinceDate,
      currentPage: page,
      pageSize: perPage,
      sortBy,
      sortOrder,
      normalizedPatterns: filter.normalizedPatterns,
    }),
    getFeedbackSummary({
      organizationId: organization.id,
      teamId: teamParam,
      sinceDate,
      normalizedPatterns: filter.normalizedPatterns,
    }),
    loadHiddenPrSummary(
      filter,
      (breakdown) =>
        countFeedbacks({
          organizationId: organization.id,
          teamId: teamParam,
          sinceDate,
          breakdown,
        }),
      { typesApplicable: false },
    ),
  ])

  return {
    feedbacks: feedbackResult.data,
    pagination: feedbackResult.pagination,
    summary,
    periodMonths,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export default function FeedbacksPage({
  loaderData: {
    feedbacks,
    pagination,
    summary,
    periodMonths,
    hiddenPrs,
    isAdmin,
  },
}: Route.ComponentProps) {
  const [, setSearchParams] = useSearchParams()
  const { sort, updateSort } = useDataTableState()

  const columns = useMemo(() => createFeedbackColumns(isAdmin), [isAdmin])
  const table = useTable({
    features: appTableFeatures,
    data: feedbacks,
    columns,
    manualSorting: true,
    manualPagination: true,
  })

  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Feedbacks</PageHeaderTitle>
          <PageHeaderDescription>{m.fb_description()}</PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions>
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
          <Select
            value={String(periodMonths)}
            onValueChange={(value) => {
              setSearchParams((prev) => {
                prev.set('period', value)
                prev.delete('page')
                return prev
              })
            }}
          >
            <SelectTrigger
              className="w-[130px]"
              aria-label={m.period_select_label()}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {periodLabel(opt.months)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PageHeaderActions>
      </PageHeader>

      {summary.totalCount === 0 ? (
        <FeedbacksEmptyState allTime={periodMonths === 'all'} />
      ) : (
        <div className="space-y-6">
          <FeedbackSummaryCards summary={summary} />

          <div className="space-y-4">
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => {
                        const canSort = header.column.getCanSort()
                        const isSorted = sort.sort_by === header.column.id
                        return (
                          <TableHead
                            key={header.id}
                            className={
                              canSort ? 'cursor-pointer select-none' : ''
                            }
                            onClick={
                              canSort
                                ? () => {
                                    if (isSorted) {
                                      updateSort({
                                        sort_by: header.column.id,
                                        sort_order:
                                          sort.sort_order === 'asc'
                                            ? 'desc'
                                            : 'asc',
                                      })
                                    } else {
                                      updateSort({
                                        sort_by: header.column.id,
                                        sort_order: 'desc',
                                      })
                                    }
                                  }
                                : undefined
                            }
                          >
                            <div className="flex items-center gap-1">
                              {header.isPlaceholder
                                ? null
                                : flexRender(
                                    header.column.columnDef.header,
                                    header.getContext(),
                                  )}
                              {canSort &&
                                (isSorted ? (
                                  sort.sort_order === 'asc' ? (
                                    <ArrowUpIcon className="h-4 w-4" />
                                  ) : (
                                    <ArrowDownIcon className="h-4 w-4" />
                                  )
                                ) : (
                                  <ArrowUpDownIcon className="text-muted-foreground h-4 w-4" />
                                ))}
                            </div>
                          </TableHead>
                        )
                      })}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.length > 0 ? (
                    table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id}>
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={columns.length}
                        className="h-24 text-center"
                      >
                        {m.fb_none()}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <DataTablePagination pagination={pagination} />
          </div>
        </div>
      )}
    </Stack>
  )
}

/**
 * No corrections yet: say where a feedback comes from instead of drawing
 * empty cards, an empty table and paging.
 */
function FeedbacksEmptyState({ allTime }: { allTime: boolean }) {
  const { orgSlug = '' } = useParams()
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {allTime ? m.fb_empty_title_all() : m.fb_empty_title_period()}
        </CardTitle>
        <CardDescription className="space-y-1">
          <span className="block">{m.fb_empty_how()}</span>
          <Link
            to={href('/:orgSlug/throughput/merged', { orgSlug })}
            className="text-foreground inline-flex min-h-6 items-center underline underline-offset-4"
          >
            {m.fb_empty_go_merged()}
          </Link>
        </CardDescription>
      </CardHeader>
    </Card>
  )
}
