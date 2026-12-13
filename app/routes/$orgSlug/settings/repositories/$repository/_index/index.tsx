import { zx } from '@coji/zodix/v4'
import { Link, href } from 'react-router'
import { z } from 'zod'
import { Badge } from '~/app/components/ui/badge'
import {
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

export const loader = async ({ params, context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })

  const pulls = await listPullRequests(organization.id, repositoryId)

  return { repositoryId, pulls }
}

const PR_STATE_LABEL = {
  open: m.pr_state_open,
  merged: m.pr_state_merged,
  closed: m.pr_state_closed,
} as const

export default function RepositoryPullsIndexPage({
  loaderData: { repositoryId, pulls },
  params,
}: Route.ComponentProps) {
  return (
    <ContentSection
      level={2}
      title={m.repos_pull_requests()}
      desc={m.repo_pulls_description()}
      fullWidth
    >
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
            {pulls.map((pull) => {
              return (
                <TableRow key={pull.number}>
                  <TableCell>{pull.number}</TableCell>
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
              )
            })}
          </TableBody>
        </Table>
      </div>
    </ContentSection>
  )
}
