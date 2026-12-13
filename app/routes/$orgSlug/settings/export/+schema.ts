import { z } from 'zod'
import { m } from '~/app/paraglide/messages'
import { parseServiceAccountKey } from './+functions/service-account-key'
import { toSheetId } from './+functions/sheet-id'

export const exportSettingsSchema = z.object({
  // The URL may be pasted as is; only the ID is saved
  sheetId: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .transform(toSheetId)
    .pipe(z.string().max(255)),
  // Write-only: blank keeps the saved key
  serviceAccountKey: z
    .string()
    .max(20000)
    .optional()
    .transform((text, ctx) => {
      if (!text?.trim()) return null
      const credentials = parseServiceAccountKey(text)
      if (!credentials) {
        ctx.addIssue({ code: 'custom', message: m.export_key_invalid() })
        return z.NEVER
      }
      return credentials
    }),
})

export enum INTENTS {
  exportSettings = 'export-settings',
}
