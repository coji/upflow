import { parseWithZod } from '@conform-to/zod/v4'
import { href, redirect } from 'react-router'
import { dataWithError } from 'remix-toast'
import { getErrorMessage } from '~/app/libs/error-message'
import { isOrgOwner } from '~/app/libs/member-role'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '../+components/content-section'
import { getOrganization } from '../+functions/organization-queries.server'
import { DeleteOrganization } from './+forms/delete-organization'
import { deleteOrganization } from './+functions/mutations.server'
import { createDeleteOrganizationSchema } from './+schema'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_danger_zone(),
    to: href('/:orgSlug/settings/danger', { orgSlug: params.orgSlug }),
  }),
}

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization: org, membership } = context.get(orgContext)
  const organization = await getOrganization(org.id)
  if (!organization) {
    throw new Response(m.not_found_organization(), { status: 404 })
  }
  return { organization, canDeleteOrganization: isOrgOwner(membership.role) }
}

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization, membership } = context.get(orgContext)
  if (!isOrgOwner(membership.role)) {
    throw new Response(m.danger_owner_only_action(), {
      status: 403,
    })
  }

  const submission = parseWithZod(await request.formData(), {
    schema: createDeleteOrganizationSchema(organization.slug),
  })
  if (submission.status !== 'success') {
    return {
      intent: 'delete-organization' as const,
      lastResult: submission.reply(),
    }
  }

  try {
    await deleteOrganization(organization.id)
  } catch (e) {
    console.error('Failed to delete organization:', e)
    const message = getErrorMessage(e)
    return dataWithError(
      {
        intent: 'delete-organization' as const,
        lastResult: submission.reply({ formErrors: [message] }),
      },
      { message },
    )
  }

  throw redirect('/')
}

export default function DangerZonePage({
  loaderData: { organization, canDeleteOrganization },
}: Route.ComponentProps) {
  return (
    <ContentSection
      title={m.settings_nav_danger_zone()}
      desc={m.danger_description()}
    >
      {canDeleteOrganization ? (
        <DeleteOrganization organization={organization} />
      ) : (
        <p className="text-muted-foreground text-sm">{m.danger_owner_only()}</p>
      )}
    </ContentSection>
  )
}
