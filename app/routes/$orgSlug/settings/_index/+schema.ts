import { z } from 'zod'
import { DURATION_BASES } from '~/app/libs/duration-basis'
import { SUPPORTED_LANGUAGES } from '~/app/libs/pr-size-prompt'
import { compileTagPattern } from '~/app/libs/tag-pattern'
import { m } from '~/app/paraglide/messages'

const VALID_TIMEZONES = new Set(Intl.supportedValuesOf('timeZone'))

export const organizationSettingsSchema = z
  .object({
    name: z
      .string()
      .min(1, { error: () => m.general_name_required() })
      .max(100),
    releaseDetectionMethod: z.enum(['branch', 'tags']),
    releaseDetectionKey: z.string().max(255),
    isActive: z
      .literal('on')
      .optional()
      .transform((val) => (val === 'on' ? 1 : 0)),
    timezone: z.string().refine((v) => VALID_TIMEZONES.has(v), {
      error: () => m.general_invalid_timezone(),
    }),
    language: z.enum(SUPPORTED_LANGUAGES),
    durationBasis: z.enum(DURATION_BASES),
  })
  .superRefine((v, ctx) => {
    if (
      v.releaseDetectionMethod === 'tags' &&
      !compileTagPattern(v.releaseDetectionKey)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['releaseDetectionKey'],
        message: m.streams_error_invalid_pattern(),
      })
    }
  })

export type OrganizationSettingsInput = z.output<
  typeof organizationSettingsSchema
>

export enum INTENTS {
  organizationSettings = 'organization-settings',
}
