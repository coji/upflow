import { parseWithZod } from '@conform-to/zod/v4'
import { PlusIcon, TrashIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { data, href, useFetcher } from 'react-router'
import { dataWithError, dataWithSuccess } from 'remix-toast'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { Button, Input, Stack, Switch } from '~/app/components/ui'
import { toast } from '~/app/components/ui/toaster'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import {
  NativeSelect,
  NativeSelectOption,
} from '~/app/components/ui/native-select'
import { getErrorMessage, toErrorReply } from '~/app/libs/error-message'
import {
  PR_FILTER_TARGET_LABELS,
  PR_FILTER_TARGETS,
  type PrFilterTarget,
  prTitleFilterPatternSchema,
} from '~/app/libs/pr-title-filter'
import { orgContext } from '~/app/middleware/context'
import {
  createPrTitleFilter,
  type DeletedPrTitleFilter,
  deletePrTitleFilter,
  updatePrTitleFilter,
} from '~/app/services/pr-title-filter/mutations.server'
import ContentSection from '../+components/content-section'
import type { Route } from './+types/index'
import { listPrTitleFiltersWithUsers } from './queries.server'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (_data: unknown, params: { orgSlug: string }) => ({
    label: m.settings_nav_pr_filters(),
    to: href('/:orgSlug/settings/pr-filters', { orgSlug: params.orgSlug }),
  }),
}

export const loader = async ({ context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const filters = await listPrTitleFiltersWithUsers(organization.id)
  return { filters }
}

const createSchema = z.object({
  intent: z.literal('create'),
  target: z.enum(PR_FILTER_TARGETS),
  pattern: prTitleFilterPatternSchema,
})

const toggleSchema = z.object({
  intent: z.literal('toggle'),
  id: z.string().min(1),
  isEnabled: z.enum(['0', '1']),
})

const deleteSchema = z.object({
  intent: z.literal('delete'),
  id: z.string().min(1),
})

// Undo of a delete: puts the filter back as it was
const restoreSchema = z.object({
  intent: z.literal('restore'),
  target: z.enum(PR_FILTER_TARGETS),
  pattern: prTitleFilterPatternSchema,
  isEnabled: z.enum(['0', '1']),
})

const actionSchema = z.discriminatedUnion('intent', [
  createSchema,
  toggleSchema,
  deleteSchema,
  restoreSchema,
])

export const action = async ({ request, context }: Route.ActionArgs) => {
  const { organization, user } = context.get(orgContext)
  const formData = await request.formData()
  const submission = parseWithZod(formData, { schema: actionSchema })
  if (submission.status !== 'success') {
    return data({ ok: false, lastResult: submission.reply() }, { status: 400 })
  }

  return match(submission.value)
    .with({ intent: 'create' }, async ({ target, pattern }) => {
      try {
        await createPrTitleFilter(organization.id, {
          target,
          pattern,
          userId: user.id,
        })
      } catch (e) {
        console.error('Failed to create pr-title-filter:', e)
        return data(
          { ok: false, lastResult: submission.reply(toErrorReply(e)) },
          { status: 400 },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.pr_filters_added() },
      )
    })
    .with({ intent: 'toggle' }, async ({ id, isEnabled }) => {
      try {
        await updatePrTitleFilter(organization.id, id, {
          isEnabled: isEnabled === '1',
          userId: user.id,
        })
      } catch (e) {
        console.error('Failed to toggle pr-title-filter:', e)
        const message = getErrorMessage(e)
        return dataWithError(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [message] }),
          },
          { message },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.pr_filters_updated() },
      )
    })
    .with({ intent: 'delete' }, async ({ id }) => {
      // Deleted right away: the page offers Undo in a toast instead of a confirm dialog
      try {
        const deleted = await deletePrTitleFilter(organization.id, id)
        return data({ ok: true, lastResult: null, deleted })
      } catch (e) {
        console.error('Failed to delete pr-title-filter:', e)
        const message = getErrorMessage(e)
        return dataWithError(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [message] }),
          },
          { message },
        )
      }
    })
    .with({ intent: 'restore' }, async ({ target, pattern, isEnabled }) => {
      try {
        await createPrTitleFilter(organization.id, {
          target,
          pattern,
          isEnabled: isEnabled === '1',
          userId: user.id,
        })
      } catch (e) {
        console.error('Failed to restore pr-title-filter:', e)
        const message = getErrorMessage(e)
        return dataWithError(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [message] }),
          },
          { message },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.pr_filters_restored({ pattern }) },
      )
    })
    .exhaustive()
}

/**
 * @param filtersKey changes whenever the list of filters changes
 */
function AddFilterForm({ filtersKey }: { filtersKey: string }) {
  const fetcher = useFetcher<typeof action>()
  const [target, setTarget] = useState<PrFilterTarget>('title')
  const [pattern, setPattern] = useState('')
  // What the last error was about. Once the pattern is edited, or the list
  // changes (say the clashing filter is deleted), the error no longer applies.
  const [checked, setChecked] = useState('')
  const errorId = useId()
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.ok) setPattern('')
  }, [fetcher.state, fetcher.data])
  const patternError =
    fetcher.state === 'idle' &&
    checked === `${target}\n${pattern}\n${filtersKey}`
      ? fetcher.data?.lastResult?.error?.pattern?.[0]
      : undefined

  return (
    <fetcher.Form
      method="post"
      className="space-y-1"
      onSubmit={() => setChecked(`${target}\n${pattern}\n${filtersKey}`)}
    >
      <input type="hidden" name="intent" value="create" />
      <div className="flex flex-wrap items-center gap-2">
        <div className="shrink-0">
          <NativeSelect
            name="target"
            aria-label={m.pr_filters_match_against()}
            value={target}
            onChange={(e) => setTarget(e.target.value as PrFilterTarget)}
          >
            {PR_FILTER_TARGETS.map((t) => (
              <NativeSelectOption key={t} value={t}>
                {PR_FILTER_TARGET_LABELS[t]()}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <Input
          name="pattern"
          aria-label={m.pr_filters_pattern_label()}
          placeholder={
            target === 'branch'
              ? m.pr_filters_branch_placeholder()
              : m.pr_filter_sheet_pattern_placeholder()
          }
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          className="min-w-0 flex-1 basis-48 sm:max-w-sm"
          aria-invalid={patternError ? true : undefined}
          aria-describedby={patternError ? errorId : undefined}
          required
          minLength={2}
          maxLength={200}
        />
        <Button
          type="submit"
          size="sm"
          loading={fetcher.state !== 'idle'}
          disabled={pattern.trim().length < 2}
        >
          <PlusIcon size={16} />
          {m.common_add()}
        </Button>
      </div>
      {patternError && (
        <p id={errorId} className="text-destructive text-sm">
          {patternError}
        </p>
      )}
    </fetcher.Form>
  )
}

function FilterRow({
  filter,
  onDelete,
  deleting,
}: {
  filter: {
    id: string
    target: PrFilterTarget
    pattern: string
    isEnabled: boolean
    createdByName: string | null
    updatedByName: string | null
    updatedAt: string
  }
  onDelete: (id: string) => void
  deleting: boolean
}) {
  const toggleFetcher = useFetcher()

  return (
    <TableRow>
      <TableCell className="text-sm">
        {PR_FILTER_TARGET_LABELS[filter.target]()}
      </TableCell>
      <TableCell className="font-mono text-sm">{filter.pattern}</TableCell>
      <TableCell>
        <Switch
          aria-label={m.pr_filters_toggle_label({ pattern: filter.pattern })}
          checked={filter.isEnabled}
          disabled={toggleFetcher.state !== 'idle'}
          onCheckedChange={(checked) => {
            const formData = new FormData()
            formData.set('intent', 'toggle')
            formData.set('id', filter.id)
            formData.set('isEnabled', checked ? '1' : '0')
            toggleFetcher.submit(formData, { method: 'post' })
          }}
        />
      </TableCell>
      <TableCell className="text-muted-foreground text-xs">
        {filter.updatedByName ?? m.pr_filters_deleted_user()}
      </TableCell>
      <TableCell>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={deleting}
          onClick={() => onDelete(filter.id)}
          aria-label={m.pr_filters_delete_label({ pattern: filter.pattern })}
        >
          <TrashIcon size={14} aria-hidden />
        </Button>
      </TableCell>
    </TableRow>
  )
}

/**
 * One delete at a time from the page, not the row: the row is gone by the time
 * the response lands, and the Undo in the toast must outlive it.
 */
function useDeleteWithUndo() {
  const deleteFetcher = useFetcher<typeof action>()
  const restoreFetcher = useFetcher<typeof action>()
  const shown = useRef<unknown>(null)

  const result = deleteFetcher.state === 'idle' ? deleteFetcher.data : null
  const deleted =
    result && 'deleted' in result
      ? (result.deleted as DeletedPrTitleFilter | null)
      : null
  useEffect(() => {
    if (!deleted || shown.current === deleted) return
    shown.current = deleted
    toast.success(m.pr_filters_deleted({ pattern: deleted.pattern }), {
      duration: 10_000,
      action: {
        label: m.common_undo(),
        onAction: () => {
          restoreFetcher.submit(
            {
              intent: 'restore',
              target: deleted.target,
              pattern: deleted.pattern,
              isEnabled: deleted.isEnabled ? '1' : '0',
            },
            { method: 'post' },
          )
        },
      },
    })
  }, [deleted, restoreFetcher])

  return {
    deleting: deleteFetcher.state !== 'idle',
    remove: (id: string) =>
      deleteFetcher.submit({ intent: 'delete', id }, { method: 'post' }),
  }
}

export default function PrFiltersPage({
  loaderData: { filters },
}: Route.ComponentProps) {
  const { deleting, remove } = useDeleteWithUndo()
  return (
    <ContentSection
      title={m.settings_nav_pr_filters()}
      desc={m.pr_filters_description()}
      fullWidth
    >
      <Stack gap="4">
        <AddFilterForm filtersKey={filters.map((f) => f.id).join(',')} />

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">
                  {m.pr_filters_col_match()}
                </TableHead>
                <TableHead>{m.pr_filter_sheet_pattern()}</TableHead>
                <TableHead className="w-24">
                  {m.pr_filters_col_enabled()}
                </TableHead>
                <TableHead className="w-40">
                  {m.pr_filters_col_last_edited_by()}
                </TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filters.length > 0 ? (
                filters.map((filter) => (
                  <FilterRow
                    key={filter.id}
                    filter={filter}
                    onDelete={remove}
                    deleting={deleting}
                  />
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    {m.pr_filters_none()}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Stack>
    </ContentSection>
  )
}
