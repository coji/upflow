import { zx } from '@coji/zodix/v4'
import { parseWithZod } from '@conform-to/zod/v4'
import { ExternalLinkIcon } from 'lucide-react'
import { data, href, redirect, useFetcher } from 'react-router'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { ExternalLink } from '~/app/components/external-link'
import { Button, Stack } from '~/app/components/ui'
import { requireOrgAdmin } from '~/app/services/auth.server'
import { getErrorMessage } from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '~/app/routes/$orgSlug/settings/+components/content-section'
import { getRepository } from '../queries.server'
import { deleteRepository } from './+functions/mutations.server'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const handle = { breadcrumb: () => ({ label: m.settings_title() }) }

export const loader = async ({ params, context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })
  const repository = await getRepository(organization.id, repositoryId)
  if (!repository) {
    throw new Response(m.not_found_repository(), { status: 404 })
  }
  return { repository }
}

const actionSchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('confirm-delete') }),
  z.object({ intent: z.literal('delete') }),
])

export const action = async ({
  request,
  params,
  context,
}: Route.ActionArgs) => {
  const { organization, membership } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })
  const repository = await getRepository(organization.id, repositoryId)
  if (!repository) {
    throw new Response(m.not_found_repository(), { status: 404 })
  }
  const formData = await request.formData()
  requireOrgAdmin(membership, organization.slug)
  const submission = parseWithZod(formData, { schema: actionSchema })
  if (submission.status !== 'success') {
    return data({ ok: false, lastResult: submission.reply() }, { status: 400 })
  }

  return match(submission.value)
    .with({ intent: 'confirm-delete' }, () => {
      return data({ ok: false, lastResult: null, shouldConfirm: true })
    })
    .with({ intent: 'delete' }, async () => {
      try {
        await deleteRepository(organization.id, repositoryId)
      } catch (e) {
        console.error('Failed to delete repository:', e)
        return data(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [getErrorMessage(e)] }),
            shouldConfirm: true,
          },
          { status: 400 },
        )
      }
      return redirect(
        href('/:orgSlug/settings/repositories', {
          orgSlug: organization.slug,
        }),
      )
    })
    .exhaustive()
}

/** Owner and name are what the crawl asks GitHub for, so they are shown, not edited */
function RepositoryIdentity({
  repository,
}: {
  repository: { owner: string; repo: string }
}) {
  const name = `${repository.owner}/${repository.repo}`
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
      <dt className="text-muted-foreground">{m.repo_owner()}</dt>
      <dd className="font-mono">{repository.owner}</dd>
      <dt className="text-muted-foreground">{m.repo_repo()}</dt>
      <dd className="flex flex-wrap items-center gap-2">
        <span className="font-mono">{repository.repo}</span>
        <ExternalLink
          href={`https://github.com/${name}`}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 underline-offset-2 hover:underline"
        >
          {m.repos_open_on_github({ name })}
          <ExternalLinkIcon aria-hidden className="size-3.5" />
        </ExternalLink>
      </dd>
    </dl>
  )
}

function DangerZone({
  repository,
}: {
  repository: { owner: string; repo: string }
}) {
  const deleteFetcher = useFetcher()

  return (
    <ContentSection
      level={2}
      title={m.settings_nav_danger_zone()}
      desc={m.repo_danger_description()}
    >
      <Button
        variant="destructive"
        onClick={() => {
          deleteFetcher.submit({ intent: 'confirm-delete' }, { method: 'post' })
        }}
      >
        {m.repo_delete()}
      </Button>
      <ConfirmDialog
        title={m.repo_delete()}
        desc={m.repo_delete_confirm({
          name: `${repository.owner}/${repository.repo}`,
        })}
        confirmText={m.common_delete()}
        destructive
        fetcher={deleteFetcher}
      >
        <input type="hidden" name="intent" value="delete" />
      </ConfirmDialog>
    </ContentSection>
  )
}

export default function RepositorySettingsPage({
  loaderData: { repository },
}: Route.ComponentProps) {
  return (
    <Stack gap="6">
      <ContentSection
        level={2}
        title={m.repo_identity_title()}
        desc={m.repo_identity_description()}
      >
        <RepositoryIdentity repository={repository} />
      </ContentSection>

      <DangerZone repository={repository} />
    </Stack>
  )
}
