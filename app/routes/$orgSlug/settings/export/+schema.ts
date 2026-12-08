import { z } from 'zod'

export const exportSettingsSchema = z.object({
  sheetId: z.string().max(255),
  clientEmail: z.email().max(255),
  privateKey: z.string().max(10000).optional().default(''),
})

export enum INTENTS {
  exportSettings = 'export-settings',
}
