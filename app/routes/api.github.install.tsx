import { Form, redirect } from 'react-router'
import { getSession } from '~/app/services/auth.server'
import {
  claimInstallStateForUser,
  getInstallStateTarget,
  InstallStateError,
} from '~/app/services/github-app-state.server'
import { getGithubAppSlug } from '~/app/services/github-octokit.server'
import type { Route } from './+types/api.github.install'
import { m } from '~/app/paraglide/messages'

function installError(error: unknown): never {
  if (error instanceof InstallStateError) {
    throw new Response(m.install_ask_owner({ reason: error.message }), {
      status: 400,
    })
  }
  throw error
}

export const loader = async ({ request, url }: Route.LoaderArgs) => {
  const state = url.searchParams.get('state')?.trim()
  if (!state) throw new Response(m.install_missing_state(), { status: 400 })

  const session = await getSession(request)
  if (!session?.user) {
    const redirectTo = url.pathname + url.search
    throw redirect(`/login?redirectTo=${encodeURIComponent(redirectTo)}`)
  }

  try {
    const target = await getInstallStateTarget(state, session.user.id)
    return { state, ...target }
  } catch (error) {
    installError(error)
  }
}

export const action = async ({ request }: Route.ActionArgs) => {
  const session = await getSession(request)
  if (!session?.user)
    throw new Response(m.install_auth_required(), { status: 401 })

  const formData = await request.formData()
  const state = formData.get('state')
  if (typeof state !== 'string' || !state.trim()) {
    throw new Response(m.install_missing_state(), { status: 400 })
  }

  const slug = await getGithubAppSlug()
  if (!slug)
    throw new Response(m.install_app_not_configured(), {
      status: 503,
    })

  try {
    await claimInstallStateForUser(state, session.user.id)
  } catch (error) {
    installError(error)
  }

  throw redirect(
    `https://github.com/apps/${encodeURIComponent(slug)}/installations/new?state=${encodeURIComponent(state)}`,
  )
}

export default function ConfirmGithubInstall({
  loaderData,
}: Route.ComponentProps) {
  return (
    <main className="mx-auto max-w-xl space-y-6 p-8">
      <h1 className="text-2xl font-semibold">{m.install_title()}</h1>
      <p>
        {m.install_description({
          name: loaderData.organizationName,
          slug: loaderData.organizationSlug,
        })}
      </p>
      <p>{m.install_confirm()}</p>
      <Form method="post">
        <input type="hidden" name="state" value={loaderData.state} />
        <button
          type="submit"
          className="rounded bg-black px-4 py-2 font-medium text-white"
        >
          {m.install_continue()}
        </button>
      </Form>
    </main>
  )
}
