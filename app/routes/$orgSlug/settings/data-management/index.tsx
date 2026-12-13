import { useState, useTransition } from 'react'
import { data, href, useFetcher, useLoaderData } from 'react-router'
import { match } from 'ts-pattern'
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Label,
  Stack,
} from '~/app/components/ui'
import { getErrorMessage } from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import { durably } from '~/app/services/durably'
import { durably as serverDurably } from '~/app/services/durably.server'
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

export const loader = ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  return data({ organizationId: organization.id })
}

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization: org } = context.get(orgContext)
  const formData = await request.formData()
  const intent = String(formData.get('intent'))

  return match(intent)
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

function RefreshSection({ isRunning }: { isRunning: boolean }) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== 'idle'
  const triggerError =
    fetcher.data?.intent === 'refresh' ? fetcher.data?.error : null

  return (
    <Stack>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-medium">{m.dm_full_refresh()}</h3>
          <p className="text-muted-foreground text-xs">
            {m.dm_full_refresh_description()}
          </p>
        </div>
        <fetcher.Form method="post" className="shrink-0">
          <input type="hidden" name="intent" value="refresh" />
          <Button type="submit" loading={isSubmitting} disabled={isRunning}>
            {isRunning ? m.dm_running() : m.dm_refresh()}
          </Button>
        </fetcher.Form>
      </div>

      {triggerError && (
        <Alert variant="destructive">
          <AlertDescription>{triggerError}</AlertDescription>
        </Alert>
      )}
    </Stack>
  )
}

function ProcessSection({ isRunning }: { isRunning: boolean }) {
  const fetcher = useFetcher()
  const [upsert, setUpsert] = useState(true)
  const [exportData, setExportData] = useState(false)
  const noneSelected = !upsert && !exportData
  const isSubmitting = fetcher.state !== 'idle'
  const triggerError =
    fetcher.data?.intent === 'process' ? fetcher.data?.error : null

  return (
    <Stack>
      <div className="space-y-1">
        <h3 className="text-sm font-medium">{m.dm_process_title()}</h3>
        <p className="text-muted-foreground text-xs">
          {m.dm_process_description()}
        </p>
      </div>
      <fetcher.Form method="post">
        <Stack gap="4">
          <input type="hidden" name="intent" value="process" />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="step-upsert"
                name="steps"
                value="upsert"
                checked={upsert}
                onCheckedChange={(c) => setUpsert(c === true)}
                disabled={isRunning}
              />
              <Label htmlFor="step-upsert" className="text-xs">
                {m.dm_step_upsert()}
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="step-export"
                name="steps"
                value="export"
                checked={exportData}
                onCheckedChange={(c) => setExportData(c === true)}
                disabled={isRunning}
              />
              <Label htmlFor="step-export" className="text-xs">
                {m.dm_step_export()}
              </Label>
            </div>
          </div>
          <div>
            <Button
              type="submit"
              loading={isSubmitting}
              disabled={noneSelected || isRunning}
            >
              {m.dm_process()}
            </Button>
          </div>
        </Stack>
      </fetcher.Form>

      {triggerError && (
        <Alert variant="destructive">
          <AlertDescription>{triggerError}</AlertDescription>
        </Alert>
      )}
    </Stack>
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
    <Stack>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-medium">{m.dm_export_title()}</h3>
          <p className="text-muted-foreground text-xs">
            {m.dm_export_description()}
          </p>
        </div>
        <Button type="button" onClick={handleDownload} className="shrink-0">
          {m.dm_download()}
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="include-raw"
          checked={includeRaw}
          onCheckedChange={(checked) => setIncludeRaw(checked === true)}
        />
        <Label htmlFor="include-raw" className="text-xs">
          {m.dm_include_raw()}
        </Label>
      </div>
    </Stack>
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
      <Stack gap="6">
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
      </Stack>
    </ContentSection>
  )
}
