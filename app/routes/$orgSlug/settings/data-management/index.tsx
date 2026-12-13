import { useState, useTransition } from 'react'
import { data, href, Link, useFetcher, useLoaderData } from 'react-router'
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
import { getTenantDb } from '~/app/services/tenant-db.server'
import {
  crawlConcurrencyKey,
  processConcurrencyKey,
} from '~/app/services/jobs/concurrency-keys.server'
import type { JobSteps } from '~/app/services/jobs/shared-steps.server'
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

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const exportSetting = await getTenantDb(organization.id)
    .selectFrom('exportSettings')
    .select('id')
    .executeTakeFirst()
  return data({
    organizationId: organization.id,
    isExportConfigured: exportSetting !== undefined,
  })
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
      const selectedSteps = formData.getAll('steps').map(String)
      const steps = {
        upsert: selectedSteps.includes('upsert'),
        export: selectedSteps.includes('export'),
      } satisfies JobSteps

      if (!steps.upsert && !steps.export) {
        return data(
          {
            intent: 'process' as const,
            error: m.dm_step_required(),
          },
          { status: 400 },
        )
      }

      try {
        await serverDurably.jobs.process.trigger(
          { organizationId: org.id, steps },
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

/**
 * One data operation: what it does on the left, its options under the
 * description, and the action on the right (stacked on phones).
 */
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

function ProcessSection({
  isRunning,
  isExportConfigured,
  orgSlug,
}: {
  isRunning: boolean
  isExportConfigured: boolean
  orgSlug: string
}) {
  const fetcher = useFetcher<ActionData>()
  const [upsert, setUpsert] = useState(true)
  const [exportData, setExportData] = useState(false)
  const noneSelected = !upsert && !(exportData && isExportConfigured)
  const isSubmitting = fetcher.state !== 'idle'
  const triggerError =
    fetcher.data?.intent === 'process' ? fetcher.data.error : null
  const formId = 'process-form'

  return (
    <OperationRow
      title={m.dm_process_title()}
      description={m.dm_process_description()}
      error={triggerError}
      control={
        <Button
          type="submit"
          form={formId}
          variant="outline"
          loading={isSubmitting}
          disabled={noneSelected || isRunning}
        >
          {isRunning ? m.dm_running() : m.dm_process()}
        </Button>
      }
    >
      <fetcher.Form method="post" id={formId} className="space-y-2">
        <input type="hidden" name="intent" value="process" />
        <CheckboxOption
          id="step-upsert"
          name="steps"
          value="upsert"
          label={m.dm_step_upsert()}
          checked={upsert}
          onCheckedChange={(c) => setUpsert(c === true)}
          disabled={isRunning}
        />
        <CheckboxOption
          id="step-export"
          name="steps"
          value="export"
          label={m.dm_step_export()}
          hint={
            isExportConfigured ? undefined : (
              <>
                {m.dm_step_export_not_configured()}{' '}
                <Link
                  to={href('/:orgSlug/settings/export', { orgSlug })}
                  className="text-foreground underline underline-offset-4"
                >
                  {m.dm_step_export_configure()}
                </Link>
              </>
            )
          }
          checked={exportData && isExportConfigured}
          onCheckedChange={(c) => setExportData(c === true)}
          disabled={isRunning || !isExportConfigured}
        />
      </fetcher.Form>
    </OperationRow>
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
  const { organizationId, isExportConfigured } = useLoaderData<typeof loader>()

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
        <ProcessSection
          isRunning={isProcessRunning}
          isExportConfigured={isExportConfigured}
          orgSlug={orgSlug}
        />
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
