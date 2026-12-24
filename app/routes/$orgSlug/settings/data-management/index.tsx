import { useState, useTransition } from 'react'
import { data, href, useFetcher, useLoaderData } from 'react-router'
import { match } from 'ts-pattern'
import {
  ConfirmDialog,
  type ConfirmDialogData,
} from '~/app/components/confirm-dialog'
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Label,
} from '~/app/components/ui'
import { getErrorMessage } from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import { durably } from '~/app/services/durably'
import { durably as serverDurably } from '~/app/services/durably.server'
import {
  crawlConcurrencyKey,
  processConcurrencyKey,
} from '~/app/services/jobs/concurrency-keys.server'
import ContentSection from '../+components/content-section'
import { JobHistory, isRunActive } from './+components/job-history'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_data_management(),
    to: href('/:orgSlug/settings/data-management', { orgSlug: params.orgSlug }),
  }),
}

export const loader = ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  return data({ organizationId: organization.id })
}

type ActionData = ConfirmDialogData & {
  intent?: 'refresh' | 'process'
  error?: string
}

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization: org } = context.get(orgContext)
  const formData = await request.formData()
  const intent = String(formData.get('intent'))

  return match(intent)
    .with('confirm-refresh', () => data({ shouldConfirm: true }))
    .with('refresh', async () => {
      try {
        await serverDurably.jobs.crawl.trigger(
          { organizationId: org.id, refresh: true },
          {
            concurrencyKey: crawlConcurrencyKey(org.id),
            labels: { organizationId: org.id },
          },
        )
        return data({ intent: 'refresh' as const, ok: true })
      } catch {
        return data(
          { intent: 'refresh' as const, error: m.dm_refresh_failed() },
          { status: 500 },
        )
      }
    })
    .with('process', async () => {
      try {
        await serverDurably.jobs.process.trigger(
          { organizationId: org.id },
          {
            concurrencyKey: processConcurrencyKey(org.id),
            labels: { organizationId: org.id },
          },
        )
        return data({ intent: 'process' as const, ok: true })
      } catch {
        return data(
          {
            intent: 'process' as const,
            error: m.dm_process_failed(),
          },
          { status: 500 },
        )
      }
    })
    .otherwise(() => data({ error: 'Invalid intent' }, { status: 400 }))
}

function OperationRow({
  title,
  description,
  control,
  children,
  error,
}: {
  title: string
  description: string
  control: React.ReactNode
  children?: React.ReactNode
  error?: string | null
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-medium">{title}</h3>
          <p className="text-muted-foreground text-sm text-pretty">
            {description}
          </p>
          {children && <div className="space-y-2 pt-2">{children}</div>}
        </div>
        <div className="shrink-0">{control}</div>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </section>
  )
}

function CheckboxOption({
  id,
  label,
  hint,
  ...props
}: React.ComponentProps<typeof Checkbox> & {
  id: string
  label: string
  hint?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" {...props} />
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm font-normal">
          {label}
        </Label>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
    </div>
  )
}

function RefreshSection({ isRunning }: { isRunning: boolean }) {
  const fetcher = useFetcher<ActionData>()
  const isSubmitting = fetcher.state !== 'idle'
  const triggerError =
    fetcher.data?.intent === 'refresh' ? fetcher.data.error : null

  return (
    <OperationRow
      title={m.dm_full_refresh()}
      description={m.dm_full_refresh_description()}
      error={triggerError}
      control={
        <>
          <Button
            type="button"
            variant="outline"
            loading={isSubmitting && !fetcher.data?.shouldConfirm}
            disabled={isRunning}
            onClick={() =>
              fetcher.submit({ intent: 'confirm-refresh' }, { method: 'post' })
            }
          >
            {isRunning ? m.dm_running() : m.dm_refresh()}
          </Button>
          <ConfirmDialog
            title={m.dm_refresh_confirm_title()}
            desc={m.dm_refresh_confirm_desc()}
            confirmText={m.dm_refresh()}
            fetcher={fetcher}
          >
            <input type="hidden" name="intent" value="refresh" />
          </ConfirmDialog>
        </>
      }
    />
  )
}

function ProcessSection({ isRunning }: { isRunning: boolean }) {
  const fetcher = useFetcher<ActionData>()
  const triggerError =
    fetcher.data?.intent === 'process' ? fetcher.data.error : null

  return (
    <OperationRow
      title={m.dm_process_title()}
      description={m.dm_process_description()}
      error={triggerError}
      control={
        <Button
          type="button"
          variant="outline"
          loading={fetcher.state !== 'idle'}
          disabled={isRunning}
          onClick={() =>
            fetcher.submit({ intent: 'process' }, { method: 'post' })
          }
        >
          {isRunning ? m.dm_running() : m.dm_process()}
        </Button>
      }
    />
  )
}

function ExportDataSection({ orgSlug }: { orgSlug: string }) {
  const [includeRaw, setIncludeRaw] = useState(false)

  const handleDownload = () => {
    const params = includeRaw ? '?includeRaw=true' : ''
    window.location.assign(
      href('/:orgSlug/settings/data-management/export-parquet', {
        orgSlug,
      }) + params,
    )
  }

  return (
    <OperationRow
      title={m.dm_export_title()}
      description={m.dm_export_description()}
      control={
        <Button type="button" variant="outline" onClick={handleDownload}>
          {m.dm_download()}
        </Button>
      }
    >
      <CheckboxOption
        id="include-raw"
        label={m.dm_include_raw()}
        checked={includeRaw}
        onCheckedChange={(checked) => setIncludeRaw(checked === true)}
      />
    </OperationRow>
  )
}

export default function DataManagementPage({
  params: { orgSlug },
}: Route.ComponentProps) {
  const { organizationId } = useLoaderData<typeof loader>()

  const { runs, page, hasMore, isLoading, nextPage, prevPage } =
    durably.useRuns({
      labels: { organizationId },
      pageSize: 10,
    })

  const { cancel, retrigger } = durably.useRunActions()
  const [isActing, startTransition] = useTransition()
  const [actionError, setActionError] = useState<string | null>(null)

  const wrapAction =
    (actionFn: (runId: string) => Promise<unknown>) => (runId: string) => {
      setActionError(null)
      startTransition(async () => {
        try {
          await actionFn(runId)
        } catch (e) {
          setActionError(getErrorMessage(e))
        }
      })
    }

  const isCrawlRunning = runs.some(
    (r) => r.jobName === 'crawl' && isRunActive(r.status),
  )
  const isProcessRunning = runs.some(
    (r) => r.jobName === 'process' && isRunActive(r.status),
  )

  return (
    <ContentSection
      title={m.settings_nav_data_management()}
      desc={m.dm_description()}
    >
      <div className="divide-y [&>*]:py-5 [&>*:first-child]:pt-0">
        <RefreshSection isRunning={isCrawlRunning} />
        <ProcessSection isRunning={isProcessRunning} />
        <ExportDataSection orgSlug={orgSlug} />
        <JobHistory
          runs={runs}
          page={page}
          hasMore={hasMore}
          isLoading={isLoading}
          onNextPage={nextPage}
          onPrevPage={prevPage}
          onCancel={wrapAction(cancel)}
          onRetrigger={wrapAction(retrigger)}
          isActing={isActing}
          actionError={actionError}
        />
      </div>
    </ContentSection>
  )
}
