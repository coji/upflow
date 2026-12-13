import { zx } from '@coji/zodix/v4'
import { SearchIcon } from 'lucide-react'
import { Form, Link, href, useSearchParams } from 'react-router'
import { z } from 'zod'
import {
  DataTablePagination,
  PAGINATION_PER_PAGE_ITEMS,
} from '~/app/components/data-table-pagination'
import { Badge } from '~/app/components/ui/badge'
import {
  Button,
  Input,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '~/app/routes/$orgSlug/settings/+components/content-section'
import type { Route } from './+types/index'
import { listPullRequests } from './queries.server'
import { m } from '~/app/paraglide/messages'

const DEFAULT_PER_PAGE = '20'

const searchSchema = z.object({
  q: z.string().catch(''),
  page: z.coerce.number().int().min(1).catch(1),
  per_page: z
    .enum(PAGINATION_PER_PAGE_ITEMS)
    .catch(DEFAULT_PER_PAGE)
    .transform(Number),
})

export const loader = async ({ params, context, url }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })
  const search = searchSchema.parse({
    q: url.searchParams.get('q') ?? '',
    page: url.searchParams.get('page') ?? 1,
    per_page: url.searchParams.get('per_page') ?? DEFAULT_PER_PAGE,
  })

  const { pulls, pagination } = await listPullRequests({
    organizationId: organization.id,
    repositoryId,
    query: search.q,
    currentPage: search.page,
    pageSize: search.per_page,
  })

  return { repositoryId, pulls, pagination, query: search.q }
}

const PR_STATE_LABEL = {
  open: m.pr_state_open,
  merged: m.pr_state_merged,
  closed: m.pr_state_closed,
} as const

export default function RepositoryPullsIndexPage({
  loaderData: { repositoryId, pulls, pagination, query },
  params,
}: Route.ComponentProps) {
  const [, setSearchParams] = useSearchParams()

  return (
    <ContentSection
      level={2}
      title={m.repos_pull_requests()}
      desc={m.repo_pulls_description()}
      fullWidth
    >
      <Stack gap="4">
        <Form method="get" role="search" className="flex max-w-md gap-2">
          <Input
            key={query}
            type="search"
            name="q"
            defaultValue={query}
            aria-label={m.repo_pulls_search_label()}
            placeholder={m.repo_pulls_search_placeholder()}
          />
          <Button type="submit" variant="outline">
            <SearchIcon aria-hidden className="size-4" />
            {m.common_search()}
          </Button>
        </Form>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{m.repo_col_number()}</TableHead>
                <TableHead>{m.repo_col_state()}</TableHead>
                <TableHead>{m.col_author()}</TableHead>
                <TableHead>{m.col_title()}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pulls.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-muted-foreground h-24 text-center whitespace-normal"
                  >
                    {query
                      ? m.repo_pulls_no_match({ query })
                      : m.repo_pulls_none()}
                  </TableCell>
                </TableRow>
              ) : (
                pulls.map((pull) => (
                  <TableRow key={pull.number}>
                    <TableCell className="tabular-nums">
                      {pull.number}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {PR_STATE_LABEL[pull.state]()}
                      </Badge>
                    </TableCell>
                    <TableCell>{pull.author}</TableCell>
                    <TableCell
                      className="min-w-48 whitespace-normal"
                      style={{
                        lineBreak: 'strict',
                        wordBreak: 'normal',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <Link
                        className="underline"
                        to={href(
                          '/:orgSlug/settings/repositories/:repository/:pull',
                          {
                            orgSlug: params.orgSlug,
                            repository: repositoryId,
                            pull: String(pull.number),
                          },
                        )}
                      >
                        {pull.title}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DataTablePagination
          pagination={pagination}
          totalLabel={m.repo_pulls_total({ count: pagination.totalItems })}
          onChange={({ page, per_page }) =>
            setSearchParams(
              (prev) => {
                if (page !== undefined) {
                  if (page <= 1) prev.delete('page')
                  else prev.set('page', String(page))
                }
                if (per_page !== undefined) {
                  if (String(per_page) === DEFAULT_PER_PAGE) {
                    prev.delete('per_page')
                  } else {
                    prev.set('per_page', String(per_page))
                  }
                }
                return prev
              },
              { preventScrollReset: true },
            )
          }
        />
      </Stack>
    </ContentSection>
  )
}
