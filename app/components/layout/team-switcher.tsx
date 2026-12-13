import { UsersIcon } from 'lucide-react'
import { useRevalidator } from 'react-router'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import { TEAM_COOKIE_MAX_AGE, TEAM_COOKIE_NAME } from '~/app/libs/team-cookie'
import { m } from '~/app/paraglide/messages'

interface Team {
  id: string
  name: string
}

function setTeamCookie(teamId: string) {
  document.cookie = `${TEAM_COOKIE_NAME}=${encodeURIComponent(teamId)}; path=/; max-age=${TEAM_COOKIE_MAX_AGE}; samesite=lax`
}

function clearTeamCookie() {
  document.cookie = `${TEAM_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`
}

export function TeamSwitcher({
  teams,
  selectedTeamId,
}: {
  teams: Team[]
  selectedTeamId: string | null
}) {
  const revalidator = useRevalidator()

  if (teams.length === 0) return null

  return (
    <Select
      value={selectedTeamId ?? '__all__'}
      onValueChange={(value) => {
        if (value === '__all__') {
          clearTeamCookie()
        } else {
          setTeamCookie(value)
        }
        revalidator.revalidate()
      }}
    >
      <SelectTrigger
        aria-label={m.team_switcher_label()}
        className="h-8 w-full justify-start border-none bg-transparent px-2 text-xs shadow-none group-data-[collapsible=icon]:hidden [&>svg:last-child]:ml-auto"
      >
        <UsersIcon className="text-muted-foreground size-4 shrink-0" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all__">{m.team_all_teams()}</SelectItem>
        {teams.map((team) => (
          <SelectItem key={team.id} value={team.id}>
            {team.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
