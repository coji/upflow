import { z } from 'zod'

export const deleteOrganizationSchema = z.object({
  organizationId: z.string().max(100),
  confirm: z.string().regex(/delete this organization/, {
    message: 'type "delete this organization" to confirm',
  }),
})

export enum INTENTS {
  deleteOrganization = 'delete-organization',
}
