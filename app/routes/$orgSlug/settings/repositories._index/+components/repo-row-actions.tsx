import type { Row } from '@tanstack/react-table'
import type { AppTableFeatures } from '~/app/components/table-features'
import {
  EyeIcon,
  GitBranchIcon,
  MoreHorizontalIcon,
  SettingsIcon,
} from 'lucide-react'
import { Link, href } from 'react-router'
import { Button } from '~/app/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/app/components/ui/dropdown-menu'
import type { RepositoryRow } from '../queries.server'
import { m } from '~/app/paraglide/messages'

export function RepoRowActions({
  row,
  orgSlug,
}: {
  row: Row<AppTableFeatures, RepositoryRow>
  orgSlug: string
}) {
  const repo = row.original

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="h-8 w-8 p-0" />}
      >
        <span className="sr-only">
          {m.row_actions_label({ name: `${repo.owner}/${repo.repo}` })}
        </span>
        <MoreHorizontalIcon className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{m.common_actions()}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={
            <Link
              to={href('/:orgSlug/settings/repositories/:repository', {
                orgSlug,
                repository: repo.id,
              })}
            />
          }
        >
          <EyeIcon className="mr-2 h-4 w-4" />
          {m.repos_pull_requests()}
        </DropdownMenuItem>
        <DropdownMenuItem
          render={
            <Link
              to={href('/:orgSlug/settings/repositories/:repository/settings', {
                orgSlug,
                repository: repo.id,
              })}
            />
          }
        >
          <SettingsIcon className="mr-2 h-4 w-4" />
          {m.settings_title()}
        </DropdownMenuItem>
        <DropdownMenuItem
          render={
            <Link
              to={href('/:orgSlug/settings/repositories/:repository/streams', {
                orgSlug,
                repository: repo.id,
              })}
            />
          }
        >
          <GitBranchIcon className="mr-2 h-4 w-4" />
          {m.streams_nav()}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
