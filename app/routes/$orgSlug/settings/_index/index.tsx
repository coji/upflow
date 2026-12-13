import { parseWithZod } from '@conform-to/zod/v4'
import { dataWithError, dataWithInfo, dataWithSuccess } from 'remix-toast'
import { getErrorMessage } from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '../+components/content-section'
import { getOrganization } from '../+functions/organization-queries.server'
import { OrganizationSettings } from './+forms/organization-settings'
import { hasOrganizationSettingsChanges } from './+functions/settings-changes'
import {
  updateOrganization,
  updateOrganizationSetting,
} from './+functions/mutations.server'
import {
  createDefaultOrganizationSetting,
  getOrganizationSetting,
} from './+functions/queries.server'
import { organizationSettingsSchema as schema } from './+schema'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization: org } = context.get(orgContext)
  const organization = await getOrganization(org.id)
  if (!organization) {
    throw new Response(m.not_found_organization(), { status: 404 })
  }
  const organizationSetting =
    (await getOrganizationSetting(org.id)) ??
    (await createDefaultOrganizationSetting(org.id))

  return { organization, organizationSetting }
}

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization } = context.get(orgContext)

  const submission = await parseWithZod(await request.formData(), { schema })
  if (submission.status !== 'success') {
    return {
      intent: 'organization-settings' as const,
      lastResult: submission.reply(),
    }
  }

  const {
    name,
    releaseDetectionMethod,
    releaseDetectionKey,
    isActive,
    timezone,
    language,
    durationBasis,
  } = submission.value

  const [current, currentSetting] = await Promise.all([
    getOrganization(organization.id),
    getOrganizationSetting(organization.id),
  ])
  if (
    current &&
    currentSetting &&
    !hasOrganizationSettingsChanges(
      { ...currentSetting, name: current.name },
      submission.value,
    )
  ) {
    return dataWithInfo(
      {
        intent: 'organization-settings' as const,
        lastResult: submission.reply(),
      },
      { message: m.settings_no_changes() },
    )
  }

  try {
    await updateOrganization(organization.id, { name })
    await updateOrganizationSetting(organization.id, {
      releaseDetectionMethod,
      releaseDetectionKey,
      isActive,
      timezone,
      language,
      durationBasis,
    })
  } catch (e) {
    console.error('Failed to update organization:', e)
    const message = getErrorMessage(e)
    return dataWithError(
      {
        intent: 'organization-settings' as const,
        lastResult: submission.reply({ formErrors: [message] }),
      },
      { message },
    )
  }

  return dataWithSuccess(
    {
      intent: 'organization-settings' as const,
      lastResult: submission.reply(),
    },
    {
      message: m.general_updated(),
    },
  )
}

export default function GeneralSettingsPage({
  loaderData: { organization, organizationSetting },
}: Route.ComponentProps) {
  return (
    <ContentSection
      title={m.settings_nav_general()}
      desc={m.general_description()}
    >
      <OrganizationSettings
        organization={organization}
        organizationSetting={organizationSetting}
      />
    </ContentSection>
  )
}
