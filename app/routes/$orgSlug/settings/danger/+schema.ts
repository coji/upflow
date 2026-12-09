import { z } from 'zod'
import { m } from '~/app/paraglide/messages'

export const deleteOrganizationSchema = z.object({
  organizationId: z.string().max(100),
  confirm: z.string().regex(/delete this organization/, {
    error: () => m.danger_confirm_message(),
  }),
})

export enum INTENTS {
  deleteOrganization = 'delete-organization',
}
