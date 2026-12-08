import { z } from 'zod'
import { SUPPORTED_LANGUAGES } from '~/app/libs/pr-size-prompt'

const VALID_TIMEZONES = new Set(Intl.supportedValuesOf('timeZone'))

export const organizationSettingsSchema = z.object({
  name: z.string().min(1, { message: 'name is required' }).max(100),
  releaseDetectionMethod: z.enum(['branch', 'tags']),
  releaseDetectionKey: z.string().max(255),
  isActive: z
    .literal('on')
    .optional()
    .transform((val) => (val === 'on' ? 1 : 0)),
  timezone: z.string().refine((v) => VALID_TIMEZONES.has(v), {
    message: 'Invalid timezone',
  }),
  language: z.enum(SUPPORTED_LANGUAGES),
})

export enum INTENTS {
  organizationSettings = 'organization-settings',
}
