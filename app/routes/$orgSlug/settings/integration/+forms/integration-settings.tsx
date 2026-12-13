import type { SubmissionResult } from '@conform-to/react'
import { FieldError } from '~/app/components/field-error'
import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import { ExternalLinkIcon } from 'lucide-react'
import { useEffect } from 'react'
import { Form, useActionData, useFetcher, useNavigation } from 'react-router'
import { toast } from '~/app/components/ui/toaster'
import type { z } from 'zod'
import type { ConfirmDialogData } from '~/app/components/confirm-dialog'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { ExternalLink } from '~/app/components/external-link'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  HStack,
  Label,
  Stack,
  Input,
} from '~/app/components/ui'
import {
  buildInstallationSettingsUrl,
  getAccountKind,
} from '~/app/libs/github-account'
import type { action } from '~/app/routes/$orgSlug/settings/integration/index'
import { match } from 'ts-pattern'
import { getConnectionStatus } from '../+functions/connection-status'
import { INTENTS, integrationSettingsSchema as schema } from '../+schema'
import { m } from '~/app/paraglide/messages'

export type GithubAppLinkSummary = {
  installationId: number
  githubOrg: string
  githubAccountType: string | null
  appRepositorySelection: 'all' | 'selected'
  suspendedAt: string | null
  membershipInitializedAt: string | null
}

export interface IntegrationSettingsProps {
  integration?: {
    provider: string
    method: 'token' | 'github_app'
    hasToken: boolean
  }
  githubAppLinks: GithubAppLinkSummary[]
}

function InstallationCard({ link }: { link: GithubAppLinkSummary }) {
  const disconnectFetcher = useFetcher<ConfirmDialogData>()
  const settingsUrl = buildInstallationSettingsUrl(link)
  const accountKind = getAccountKind(link)
  const kindPrefix =
    accountKind === 'personal'
      ? m.int_personal_account()
      : accountKind === 'organization'
        ? m.int_organization()
        : ''
  const isSuspended = link.suspendedAt !== null
  const needsRepair = link.membershipInitializedAt === null

  return (
    <Stack gap="2" className="border-muted rounded-md border p-3">
      <div className="space-y-1">
        <p className="text-sm">
          {kindPrefix}
          <span className="font-medium">{link.githubOrg}</span>
          {link.appRepositorySelection === 'selected' ? (
            <span className="text-muted-foreground">
              {' '}
              {m.int_selected_only()}
            </span>
          ) : null}
        </p>
        <p className="text-muted-foreground text-xs">
          {m.int_installation({ id: String(link.installationId) })}
        </p>
      </div>

      {isSuspended && (
        <Alert variant="destructive">
          <AlertTitle>{m.int_suspended()}</AlertTitle>
          <AlertDescription>{m.int_suspended_description()}</AlertDescription>
        </Alert>
      )}

      {needsRepair && (
        <Alert>
          <AlertTitle>{m.int_initializing()}</AlertTitle>
          <AlertDescription>
            {m.int_initializing_description()}
          </AlertDescription>
        </Alert>
      )}

      <HStack className="flex-wrap">
        {settingsUrl && (
          <Button
            variant="outline"
            size="sm"
            render={<ExternalLink href={settingsUrl} />}
          >
            <ExternalLinkIcon className="mr-1 h-4 w-4" />
            {m.int_app_settings()}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            disconnectFetcher.submit(
              {
                intent: INTENTS.confirmDisconnectGithubAppLink,
                installationId: String(link.installationId),
              },
              { method: 'POST' },
            )
          }}
        >
          {m.int_disconnect()}
        </Button>
      </HStack>

      <ConfirmDialog
        title={m.int_disconnect_title()}
        desc={m.int_disconnect_confirm({
          id: String(link.installationId),
          org: link.githubOrg,
        })}
        confirmText={m.int_disconnect()}
        destructive
        fetcher={disconnectFetcher}
      >
        <input
          type="hidden"
          name="intent"
          value={INTENTS.disconnectGithubAppLink}
        />
        <input
          type="hidden"
          name="installationId"
          value={String(link.installationId)}
        />
      </ConfirmDialog>
    </Stack>
  )
}

function GitHubAppSection({
  integration,
  githubAppLinks,
}: Pick<IntegrationSettingsProps, 'integration' | 'githubAppLinks'>) {
  const revertFetcher = useFetcher<ConfirmDialogData>()
  const copyFetcher = useFetcher<typeof action>()

  useEffect(() => {
    if (copyFetcher.state !== 'idle') return
    const d = copyFetcher.data
    if (
      !d ||
      typeof d !== 'object' ||
      !('intent' in d) ||
      d.intent !== INTENTS.copyInstallUrl ||
      !('installUrl' in d) ||
      typeof d.installUrl !== 'string'
    ) {
      return
    }
    void navigator.clipboard.writeText(d.installUrl).then(
      () => {
        toast.success(m.int_copied())
        copyFetcher.reset()
      },
      () => {
        toast.error(m.int_copy_failed())
        copyFetcher.reset()
      },
    )
  }, [copyFetcher.state, copyFetcher.data, copyFetcher.reset])

  const hasAnyLink = githubAppLinks.length > 0
  const needsReconnect = integration?.method === 'github_app' && !hasAnyLink

  const tokenNote = !integration?.hasToken ? (
    <p className="text-muted-foreground text-xs">{m.int_no_token_note()}</p>
  ) : null

  return (
    <Stack gap="2" className="rounded-lg border p-4">
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          GitHub App
          {!hasAnyLink && <Badge>{m.int_app_recommended()}</Badge>}
        </h3>
        <p className="text-muted-foreground text-sm">
          {m.int_app_description()}
        </p>
      </div>

      {hasAnyLink && (
        <Stack gap="2">
          {githubAppLinks.map((link) => (
            <InstallationCard key={link.installationId} link={link} />
          ))}
          <HStack className="flex-wrap">
            <Form method="POST">
              <input
                type="hidden"
                name="intent"
                value={INTENTS.installGithubApp}
              />
              <Button type="submit" size="sm" variant="outline">
                {m.int_add_account()}
              </Button>
            </Form>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={copyFetcher.state !== 'idle'}
              onClick={() => {
                copyFetcher.submit(
                  { intent: INTENTS.copyInstallUrl },
                  { method: 'POST' },
                )
              }}
            >
              {m.int_copy_url()}
            </Button>
          </HStack>
          {tokenNote}
        </Stack>
      )}

      {needsReconnect && (
        <Stack gap="2">
          <Alert>
            <AlertTitle>{m.int_reconnect_required()}</AlertTitle>
            <AlertDescription>{m.int_reconnect_description()}</AlertDescription>
          </Alert>
          <HStack className="flex-wrap">
            <Form method="POST">
              <input
                type="hidden"
                name="intent"
                value={INTENTS.installGithubApp}
              />
              <Button type="submit" size="sm">
                {m.int_reinstall()}
              </Button>
            </Form>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={copyFetcher.state !== 'idle'}
              onClick={() => {
                copyFetcher.submit(
                  { intent: INTENTS.copyInstallUrl },
                  { method: 'POST' },
                )
              }}
            >
              {m.int_copy_url()}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                revertFetcher.submit(
                  { intent: INTENTS.confirmRevertToToken },
                  { method: 'POST' },
                )
              }}
            >
              {m.int_revert()}
            </Button>
          </HStack>
          {tokenNote}
          <ConfirmDialog
            title={m.int_revert_title()}
            desc={m.int_revert_confirm()}
            confirmText={m.int_revert()}
            destructive
            fetcher={revertFetcher}
          >
            <input type="hidden" name="intent" value={INTENTS.revertToToken} />
          </ConfirmDialog>
        </Stack>
      )}

      {!hasAnyLink && !needsReconnect && (
        <Stack gap="2">
          <HStack className="flex-wrap">
            <Form method="POST">
              <input
                type="hidden"
                name="intent"
                value={INTENTS.installGithubApp}
              />
              <Button type="submit" size="sm">
                {m.int_install()}
              </Button>
            </Form>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={copyFetcher.state !== 'idle'}
              onClick={() => {
                copyFetcher.submit(
                  { intent: INTENTS.copyInstallUrl },
                  { method: 'POST' },
                )
              }}
            >
              {m.int_copy_url()}
            </Button>
          </HStack>
        </Stack>
      )}
    </Stack>
  )
}

/** One line that says how this org is connected to GitHub right now. */
function ConnectionStatusLine({
  integration,
  githubAppLinks,
}: IntegrationSettingsProps) {
  const status = getConnectionStatus(integration, githubAppLinks)
  const { label, attention, warn } = match(status)
    .with({ kind: 'github_app' }, (s) => ({
      label: m.int_status_app({ count: s.accounts }),
      attention: false,
      warn:
        s.suspended > 0 ? m.int_status_suspended({ count: s.suspended }) : null,
    }))
    .with({ kind: 'reconnect_required' }, () => ({
      label: m.int_reconnect_required(),
      attention: true,
      warn: null,
    }))
    .with({ kind: 'token' }, () => ({
      label: m.int_pat(),
      attention: false,
      warn: null,
    }))
    .with({ kind: 'none' }, () => ({
      label: m.int_status_none(),
      attention: true,
      warn: null,
    }))
    .exhaustive()

  return (
    <dl className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
      <dt className="text-muted-foreground">{m.int_status_label()}</dt>
      <dd className="flex flex-wrap items-center gap-2 font-medium">
        <span className={attention ? 'text-destructive' : undefined}>
          {label}
        </span>
        {warn && (
          <Badge variant="outline" className="text-destructive">
            {warn}
          </Badge>
        )}
      </dd>
    </dl>
  )
}

export const IntegrationSettings = ({
  integration,
  githubAppLinks,
}: IntegrationSettingsProps) => {
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const isSubmitting =
    navigation.state === 'submitting' &&
    navigation.formData?.get('intent') === INTENTS.integrationSettings

  const hasAnyLink = githubAppLinks.length > 0
  const needsReconnect = integration?.method === 'github_app' && !hasAnyLink
  const showPatSection = !(integration?.method === 'github_app' && hasAnyLink)

  const integrationLastResult =
    actionData &&
    'intent' in actionData &&
    actionData.intent === INTENTS.integrationSettings &&
    'lastResult' in actionData
      ? actionData.lastResult
      : undefined

  const [form, { provider, method, privateToken }] = useForm<
    z.input<typeof schema>
  >({
    lastResult: integrationLastResult as SubmissionResult<string[]> | undefined,
    defaultValue: integration
      ? {
          provider: integration.provider,
          method: needsReconnect ? 'github_app' : 'token',
        }
      : { provider: 'github', method: 'token' },
    onValidate: ({ formData }) => parseWithZod(formData, { schema }),
  })

  return (
    <Stack gap="4">
      <ConnectionStatusLine
        integration={integration}
        githubAppLinks={githubAppLinks}
      />
      <GitHubAppSection
        integration={integration}
        githubAppLinks={githubAppLinks}
      />
      {showPatSection && (
        <Form
          method="POST"
          className="rounded-lg border p-4"
          {...getFormProps(form)}
        >
          <input
            type="hidden"
            name="intent"
            value={INTENTS.integrationSettings}
          />
          <Stack>
            {/* GitHub and the token method are the only choices here, so
                they are sent as fixed values rather than one-option radios */}
            <input type="hidden" name={provider.name} value="github" />
            <input
              type="hidden"
              name={method.name}
              value={needsReconnect ? 'github_app' : 'token'}
            />
            <div className="space-y-1 pb-2">
              <h3 className="text-sm font-medium">{m.int_pat()}</h3>
              <p className="text-muted-foreground text-sm">
                {m.int_pat_description()}
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor={privateToken.id}>{m.int_private_token()}</Label>
              {/* A secret: masked, and kept out of autofill and spell check */}
              <Input
                {...getInputProps(privateToken, { type: 'password' })}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  integration?.hasToken ? m.int_token_set() : undefined
                }
              />
              <FieldError field={privateToken} />
            </div>

            {form.errors && (
              <Alert variant="destructive">
                <AlertTitle>{m.common_system_error()}</AlertTitle>
                <AlertDescription>{form.errors}</AlertDescription>
              </Alert>
            )}

            <div>
              <Button type="submit" variant="outline" loading={isSubmitting}>
                {m.common_save()}
              </Button>
            </div>
          </Stack>
        </Form>
      )}
    </Stack>
  )
}
