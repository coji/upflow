import { href, Link } from 'react-router'
import { Badge, Stack } from '~/app/components/ui'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { PR_TYPES, PR_TYPE_LABELS, type PrType } from '~/app/libs/pr-type'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '../+components/content-section'
import type { Route } from './+types/index'
import {
  countPullRequestsByType,
  listSignalConflictPullRequests,
} from './queries.server'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_pr_types(),
    to: href('/:orgSlug/settings/pr-types', { orgSlug: params.orgSlug }),
  }),
}

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const [counts, conflicts] = await Promise.all([
    countPullRequestsByType(organization.id),
    listSignalConflictPullRequests(organization.id),
  ])
  return { counts, conflicts }
}

export default function PrTypesSettingsPage({
  loaderData: { counts, conflicts },
  params: { orgSlug },
}: Route.ComponentProps) {
  const countOf = (type: PrType | null) =>
    counts.find((c) => c.prType === type)?.count ?? 0
  const unclassified = countOf(null)

  return (
    <ContentSection
      title={m.settings_nav_pr_types()}
      desc={m.pr_types_description()}
      fullWidth
    >
      <Stack gap="6">
        <div className="flex flex-wrap gap-2">
          {PR_TYPES.map((type) => (
            <Badge key={type} variant="outline">
              {PR_TYPE_LABELS[type]()}:{' '}
              {countOf(type).toLocaleString(getLocale())}
            </Badge>
          ))}
          {unclassified > 0 && (
            <Badge variant="secondary">
              {m.pr_types_not_classified_yet({
                count: unclassified.toLocaleString(getLocale()),
              })}
            </Badge>
          )}
        </div>
        {unclassified > 0 && (
          // A count with no next step leaves the admin guessing; say how these get classified
          <p className="text-muted-foreground text-sm">
            {m.pr_types_unclassified_hint()}{' '}
            <Link
              to={href('/:orgSlug/settings/data-management', { orgSlug })}
              className="text-foreground underline underline-offset-4"
            >
              {m.settings_nav_data_management()}
            </Link>
          </p>
        )}

        <div className="space-y-1">
          <h3 className="font-medium">{m.pr_types_conflicts_title()}</h3>
          <p className="text-muted-foreground text-sm">
            {m.pr_types_conflicts_description()}
          </p>
        </div>

        {conflicts.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {m.pr_types_no_conflicts()}
          </p>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{m.pr_types_col_pr()}</TableHead>
                  <TableHead>{m.common_branch()}</TableHead>
                  <TableHead>{m.pr_types_col_classified_as()}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {conflicts.map((pr) => (
                  <TableRow key={`${pr.repositoryId}:${pr.number}`}>
                    <TableCell className="max-w-md">
                      <a
                        href={pr.url}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        <span className="text-muted-foreground">
                          {pr.owner}/{pr.repo}#{pr.number}
                        </span>{' '}
                        {pr.title}
                      </a>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {pr.sourceBranch} → {pr.targetBranch}
                    </TableCell>
                    <TableCell>
                      {pr.prType
                        ? PR_TYPE_LABELS[pr.prType as PrType]()
                        : m.pr_types_not_classified()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Stack>
    </ContentSection>
  )
}
