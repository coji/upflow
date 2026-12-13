import { redirect } from 'react-router'
import { auth, requireUser } from '~/app/services/auth.server'
import type { Route } from './+types/logout'

export const action = async ({ request }: Route.ActionArgs) => {
  await requireUser(request)
  await auth.api.signOut({
    headers: request.headers,
  })
  return redirect('/login')
}
