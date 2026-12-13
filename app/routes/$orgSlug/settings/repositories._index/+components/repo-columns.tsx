import type { ColumnDef } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import { AlertTriangleIcon, ExternalLinkIcon } from 'lucide-react'
import { Link, href, useFetcher } from 'react-router'
import { match } from 'ts-pattern'
import { ExternalLink } from '~/app/components/external-link'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/app/components/ui'
import { Badge } from '~/app/components/ui/badge'
import { Button } from '~/app/components/ui/button'
import { Checkbox } from '~/app/components/ui/checkbox'
import { isRepositoryBroken } from '~/app/libs/github-account'
import type { TeamRow } from '~/app/services/team-queries.server'
import type { RepositoryRow } from '../queries.server'
import { DataTableColumnHeader } from './data-table-column-header'
import { RepoRowActions } from './repo-row-actions'
import { m } from '~/app/paraglide/messages'

const releaseMethodLabel = (method: string) =>
  method === 'branch'
    ? m.common_branch()
    : method === 'tags'
      ? m.common_tags()
      : method

function NeedsReconnectionBadge({ repositoryId }: { repositoryId: string }) {
  const fetcher = useFetcher()
  const isReassigning = fetcher.state !== 'idle'
  return (
    <span className="ml-2 inline-flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="destructive" className="gap-1">
            <AlertTriangleIcon className="h-3 w-3" />
            {m.repos_needs_reconnection()}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>{m.repos_needs_reconnection_tooltip()}</TooltipContent>
      </Tooltip>
      <fetcher.Form method="post">
        <input type="hidden" name="intent" value="reassignBroken" />
        <input type="hidden" name="repositoryId" value={repositoryId} />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          loading={isReassigning}
        >
          {m.repos_reassign()}
        </Button>
      </fetcher.Form>
    </span>
  )
}

function TeamSelect({
  repoName,
  repositoryId,
  currentTeamId,
  teams,
}: {
  repoName: string
  repositoryId: string
  currentTeamId: string | null
  teams: TeamRow[]
}) {
  const fetcher = useFetcher()

  return (
    <Select
      defaultValue={currentTeamId ?? '__none__'}
      onValueChange={(value) => {
        const formData = new FormData()
        formData.set('intent', 'updateTeam')
        formData.set('repositoryId', repositoryId)
        formData.set('teamId', value === '__none__' ? '' : value)
        fetcher.submit(formData, { method: 'post' })
      }}
    >
      <SelectTrigger
        className="h-8 w-36"
        aria-label={m.repos_team_select_label({ repo: repoName })}
      >
        <SelectValue placeholder={m.review_status_unassigned()} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none__">{m.review_status_unassigned()}</SelectItem>
        {teams.map((team) => (
          <SelectItem key={team.id} value={team.id}>
            {team.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export const createColumns = (
  orgSlug: string,
  teams: TeamRow[],
  integrationMethod: 'token' | 'github_app' | null,
): ColumnDef<AppTableFeatures, RepositoryRow, any>[] => [
  {
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && 'indeterminate')
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label={m.repos_select_all()}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label={m.repos_select_row({
          name: `${row.original.owner}/${row.original.repo}`,
        })}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    id: 'repo',
    accessorFn: (row) => `${row.owner}/${row.repo}`,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={m.repos_col_repository()} />
    ),
    cell: ({ row }) => {
      const { id, owner, repo, provider } = row.original
      const repoUrl = match(provider)
        .with('github', () => `https://github.com/${owner}/${repo}`)
        .otherwise(() => '')
      const isBroken = isRepositoryBroken(row.original, integrationMethod)
      return (
        <span className="inline-flex items-center gap-1.5">
          <Link
            to={href('/:orgSlug/settings/repositories/:repository', {
              orgSlug,
              repository: id,
            })}
            className="font-medium hover:underline"
          >
            {owner}/{repo}
          </Link>
          {repoUrl && (
            <ExternalLink
              href={repoUrl}
              aria-label={m.repos_open_on_github({ name: `${owner}/${repo}` })}
              className="text-muted-foreground hover:text-foreground"
            >
              <ExternalLinkIcon className="size-3.5" />
            </ExternalLink>
          )}
          {isBroken && <NeedsReconnectionBadge repositoryId={id} />}
        </span>
      )
    },
    enableHiding: false,
  },
  {
    accessorKey: 'teamName',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={m.repos_col_team()} />
    ),
    cell: ({ row }) => (
      <TeamSelect
        repoName={`${row.original.owner}/${row.original.repo}`}
        repositoryId={row.original.id}
        currentTeamId={row.original.teamId}
        teams={teams}
      />
    ),
  },
  {
    id: 'releaseStreams',
    header: () => m.repos_col_release_streams(),
    cell: ({ row }) => {
      const {
        releaseDetectionMethod,
        releaseDetectionKey,
        releaseStreamCount,
      } = row.original
      if (!releaseDetectionMethod) {
        return (
          <span className="text-muted-foreground text-sm">
            {m.repos_release_streams_none()}
          </span>
        )
      }
      const extra = Number(releaseStreamCount ?? 0) - 1
      return (
        <span className="inline-flex items-center gap-2">
          <Badge variant="outline">
            {releaseMethodLabel(releaseDetectionMethod)}
          </Badge>
          <code className="text-sm">{releaseDetectionKey}</code>
          {extra > 0 && (
            <Badge variant="secondary">
              {m.repos_release_streams_more({ count: extra })}
            </Badge>
          )}
        </span>
      )
    },
    enableSorting: false,
  },
  {
    id: 'actions',
    // Phones: keep the row menu on screen while the table scrolls
    meta: {
      className:
        'max-sm:bg-background max-sm:sticky max-sm:right-0 max-sm:border-l',
    },
    cell: ({ row }) => <RepoRowActions row={row} orgSlug={orgSlug} />,
  },
]
