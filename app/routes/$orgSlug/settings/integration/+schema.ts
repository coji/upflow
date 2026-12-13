import { z } from 'zod'

export const integrationSettingsSchema = z.object({
  provider: z.enum(['github']),
  method: z.enum(['token', 'github_app']),
  // A whitespace-only token is a blank one: the action keeps the saved token
  privateToken: z.string().trim().max(500).optional().default(''),
})

export enum INTENTS {
  integrationSettings = 'integration-settings',
  installGithubApp = 'install-github-app',
  copyInstallUrl = 'copy-install-url',
  disconnectGithubAppLink = 'disconnect-github-app-link',
  confirmDisconnectGithubAppLink = 'confirm-disconnect-github-app-link',
  revertToToken = 'revert-to-token',
  confirmRevertToToken = 'confirm-revert-to-token',
}

export const integrationActionSchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal(INTENTS.confirmDisconnectGithubAppLink) }),
  z.object({
    intent: z.literal(INTENTS.disconnectGithubAppLink),
    installationId: z.coerce.number().int().positive(),
  }),
  z.object({ intent: z.literal(INTENTS.confirmRevertToToken) }),
  z.object({ intent: z.literal(INTENTS.revertToToken) }),
  z.object({ intent: z.literal(INTENTS.installGithubApp) }),
  z.object({ intent: z.literal(INTENTS.copyInstallUrl) }),
  z
    .object({ intent: z.literal(INTENTS.integrationSettings) })
    .merge(integrationSettingsSchema),
])
