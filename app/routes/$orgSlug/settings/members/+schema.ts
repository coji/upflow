import { z } from 'zod'

export const changeRoleSchema = z.object({
  intent: z.literal('changeRole'),
  memberId: z.string().min(1),
  role: z.enum(['owner', 'admin', 'member']),
})

const confirmRemoveMemberSchema = z.object({
  intent: z.literal('confirm-removeMember'),
  memberId: z.string().min(1),
})

const removeMemberSchema = z.object({
  intent: z.literal('removeMember'),
  memberId: z.string().min(1),
})

export const actionSchema = z.discriminatedUnion('intent', [
  changeRoleSchema,
  confirmRemoveMemberSchema,
  removeMemberSchema,
])
