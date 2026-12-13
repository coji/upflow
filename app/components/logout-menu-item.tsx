import { href, useFetcher } from 'react-router'
import { DropdownMenuItem } from '~/app/components/ui'
import { m } from '~/app/paraglide/messages'

/** Menu item that signs the user out through the /logout action. */
export const DropdownMenuLogout = () => {
  const fetcher = useFetcher()

  return (
    <DropdownMenuItem
      onClick={() =>
        fetcher.submit(null, { method: 'POST', action: href('/logout') })
      }
    >
      {m.sign_out()}
    </DropdownMenuItem>
  )
}
