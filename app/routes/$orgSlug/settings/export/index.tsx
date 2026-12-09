import { parseWithZod } from '@conform-to/zod/v4'
import { href } from 'react-router'
import { dataWithError, dataWithSuccess } from 'remix-toast'
import { getErrorMessage } from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '../+components/content-section'
import { ExportSettings } from './+forms/export-settings'
import { upsertExportSetting } from './+functions/mutations.server'
import { getExportSettingForDisplay } from './+functions/queries.server'
import { exportSettingsSchema as schema } from './+schema'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_export(),
    to: href('/:orgSlug/settings/export', { orgSlug: params.orgSlug }),
  }),
}

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const exportSetting = await getExportSettingForDisplay(organization.id)
  return { exportSetting }
}

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization } = context.get(orgContext)

  const submission = await parseWithZod(await request.formData(), { schema })
  if (submission.status !== 'success') {
    return {
      intent: 'export-settings' as const,
      lastResult: submission.reply(),
    }
  }

  try {
    const { sheetId, clientEmail, privateKey } = submission.value
    await upsertExportSetting(organization.id, {
      sheetId,
      clientEmail,
      privateKey,
    })
  } catch (e) {
    console.error('Failed to save export settings:', e)
    const message = getErrorMessage(e)
    return dataWithError(
      {
        intent: 'export-settings' as const,
        lastResult: submission.reply({ formErrors: [message] }),
      },
      { message },
    )
  }
  return dataWithSuccess(
    {
      intent: 'export-settings' as const,
      lastResult: submission.reply(),
    },
    {
      message: m.export_updated(),
    },
  )
}

export default function ExportSettingsPage({
  loaderData: { exportSetting },
}: Route.ComponentProps) {
  return (
    <ContentSection
      title={m.settings_nav_export()}
      desc={m.export_description()}
    >
      <ExportSettings exportSetting={exportSetting} />
    </ContentSection>
  )
}
