import type { RunStatus, TypedClientRun } from '@coji/durably-react'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Stack,
} from '~/app/components/ui'
import { Progress } from '~/app/components/ui/progress'
import dayjs from '~/app/libs/dayjs'
import { getLocale } from '~/app/libs/locale'
import { m } from '~/app/paraglide/messages'

type Run = TypedClientRun<
  Record<string, unknown>,
  Record<string, unknown> | undefined
>

export function isRunActive(status: RunStatus): boolean {
  return status === 'pending' || status === 'leased' || status === 'waiting'
}

const jobNameColors: Record<string, string> = {
  crawl: 'bg-blue-100 text-blue-800',
  process: 'bg-purple-100 text-purple-800',
  classify: 'bg-amber-100 text-amber-800',
  backfill: 'bg-emerald-100 text-emerald-800',
}

const RUN_STATUS_LABEL: Partial<Record<RunStatus, () => string>> = {
  pending: m.job_status_pending,
  leased: m.job_status_leased,
  waiting: m.job_status_waiting,
  completed: m.job_status_completed,
  failed: m.job_status_failed,
  cancelled: m.job_status_cancelled,
}

function StatusBadge({ status }: { status: RunStatus }) {
  const variant =
    {
      pending: 'outline' as const,
      leased: 'secondary' as const,
      waiting: 'secondary' as const,
      completed: 'default' as const,
      failed: 'destructive' as const,
      cancelled: 'outline' as const,
    }[status] ?? ('outline' as const)

  return (
    <Badge variant={variant}>{RUN_STATUS_LABEL[status]?.() ?? status}</Badge>
  )
}

function RunItem({
  run,
  onCancel,
  onRetrigger,
  isActing,
}: {
  run: Run
  onCancel: (runId: string) => void
  onRetrigger: (runId: string) => void
  isActing: boolean
}) {
  const isRunning = isRunActive(run.status)
  const canRetrigger = run.status === 'failed' || run.status === 'cancelled'

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`rounded px-1.5 py-0.5 text-xs font-medium ${jobNameColors[run.jobName] ?? 'bg-gray-100 text-gray-800'}`}
          >
            {run.jobName}
          </span>
          <StatusBadge status={run.status} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground text-xs">
            {dayjs.utc(run.createdAt).locale(getLocale()).fromNow()}
          </span>
          {isRunning && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => onCancel(run.id)}
              disabled={isActing}
            >
              {m.common_cancel()}
            </Button>
          )}
          {canRetrigger && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => onRetrigger(run.id)}
              disabled={isActing}
            >
              {m.job_retry()}
            </Button>
          )}
        </div>
      </div>

      {isRunning && run.progress && (
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">
            {run.progress.message ?? m.job_processing()}
          </p>
          {run.progress.current != null &&
            run.progress.total != null &&
            run.progress.total > 0 && (
              <Progress
                value={(run.progress.current / run.progress.total) * 100}
                className="h-1.5"
              />
            )}
        </div>
      )}

      {run.status === 'completed' && run.output && (
        <p className="text-muted-foreground text-xs">
          {(() => {
            const pullCount = (run.output as { pullCount?: number }).pullCount
            return pullCount != null
              ? m.job_prs_updated({ count: pullCount })
              : m.job_done()
          })()}
        </p>
      )}

      {run.status === 'failed' && run.error && (
        <p className="text-xs text-red-600">{run.error}</p>
      )}
    </div>
  )
}

export function JobHistory({
  runs,
  page,
  hasMore,
  isLoading,
  onNextPage,
  onPrevPage,
  onCancel,
  onRetrigger,
  isActing,
  actionError,
}: {
  runs: Run[]
  page: number
  hasMore: boolean
  isLoading: boolean
  onNextPage: () => void
  onPrevPage: () => void
  onCancel: (runId: string) => void
  onRetrigger: (runId: string) => void
  isActing: boolean
  actionError: string | null
}) {
  return (
    <Stack>
      <div className="space-y-1">
        <h3 className="text-sm font-medium">{m.job_history_title()}</h3>
        <p className="text-muted-foreground text-xs">
          {m.job_history_description()}
        </p>
      </div>

      {actionError && (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {isLoading && runs.length === 0 ? (
        <p className="text-muted-foreground text-xs">{m.common_loading()}</p>
      ) : runs.length === 0 ? (
        <p className="text-muted-foreground text-xs">{m.job_history_none()}</p>
      ) : (
        <Stack gap="2">
          {runs.map((run) => (
            <RunItem
              key={run.id}
              run={run}
              onCancel={onCancel}
              onRetrigger={onRetrigger}
              isActing={isActing}
            />
          ))}
        </Stack>
      )}

      {(page > 0 || hasMore) && (
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={onPrevPage}
            disabled={page === 0}
          >
            {m.common_prev()}
          </Button>
          <span className="text-muted-foreground text-xs">
            {m.common_page({ page: page + 1 })}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onNextPage}
            disabled={!hasMore}
          >
            {m.common_next()}
          </Button>
        </div>
      )}
    </Stack>
  )
}
