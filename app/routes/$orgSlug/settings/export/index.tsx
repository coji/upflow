import { parseWithZod } from '@conform-to/zod/v4'
import { href } from 'react-router'
import { dataWithError, dataWithInfo, dataWithSuccess } from 'remix-toast'
import { getErrorMessage, toErrorReply } from '~/app/libs/error-message'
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
  // The key is a secret: never send it back in the form state
  const hideFields = ['serviceAccountKey']
  if (submission.status !== 'success') {
    return {
      intent: 'export-settings' as const,
      lastResult: submission.reply({ hideFields }),
    }
  }

  let changed: boolean
  try {
    changed = await upsertExportSetting(organization.id, {
      sheetId: submission.value.sheetId,
      credentials: submission.value.serviceAccountKey,
    })
  } catch (e) {
    console.error('Failed to save export settings:', e)
    return dataWithError(
      {
        intent: 'export-settings' as const,
        lastResult: submission.reply({ ...toErrorReply(e), hideFields }),
      },
      { message: getErrorMessage(e) },
    )
  }
  if (!changed) {
    return dataWithInfo(
      {
        intent: 'export-settings' as const,
        lastResult: submission.reply({ resetForm: true }),
      },
      { message: m.settings_no_changes() },
    )
  }
  return dataWithSuccess(
    {
      intent: 'export-settings' as const,
      lastResult: submission.reply({ resetForm: true }),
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
      {/*
        A save resets the form (the key must not stay in the input), and a
        reset goes back to the values the form was mounted with. Remount when
        the saved values change so the reset lands on what was just saved.
      */}
      <ExportSettings
        key={`${exportSetting?.sheetId ?? ''}\n${exportSetting?.clientEmail ?? ''}`}
        exportSetting={exportSetting}
      />
    </ContentSection>
  )
}
