import { z } from 'zod'
import { m } from '~/app/paraglide/messages'

/** The user confirms by typing the organization's slug exactly (surrounding spaces ignored) */
export const isDeleteConfirmed = (input: string, slug: string) =>
  input.trim() === slug

export const createDeleteOrganizationSchema = (slug: string) =>
  z.object({
    organizationId: z.string().max(100),
    confirm: z
      .string({ error: () => m.danger_confirm_message({ slug }) })
      .refine((v) => isDeleteConfirmed(v, slug), {
        error: () => m.danger_confirm_message({ slug }),
      }),
  })

export enum INTENTS {
  deleteOrganization = 'delete-organization',
}
