import { parseWithZod } from '@conform-to/zod/v4'
import { PlusIcon, TrashIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { data, href, useFetcher } from 'react-router'
import { dataWithError, dataWithSuccess } from 'remix-toast'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import { Button, Input, Stack, Switch } from '~/app/components/ui'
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

const confirmDeleteSchema = z.object({
  intent: z.literal('confirm-delete'),
  id: z.string().min(1),
})

const deleteSchema = z.object({
  intent: z.literal('delete'),
  id: z.string().min(1),
})

const actionSchema = z.discriminatedUnion('intent', [
  createSchema,
  toggleSchema,
  confirmDeleteSchema,
  deleteSchema,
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
    .with({ intent: 'confirm-delete' }, () => {
      return data({ ok: false, lastResult: null, shouldConfirm: true })
    })
    .with({ intent: 'delete' }, async ({ id }) => {
      try {
        await deletePrTitleFilter(organization.id, id)
      } catch (e) {
        console.error('Failed to delete pr-title-filter:', e)
        const message = getErrorMessage(e)
        return data(
          {
            ok: false,
            lastResult: submission.reply({ formErrors: [message] }),
            shouldConfirm: true,
          },
          { status: 400 },
        )
      }
      return dataWithSuccess(
        { ok: true, lastResult: null },
        { message: m.pr_filters_deleted() },
      )
    })
    .exhaustive()
}

function AddFilterForm() {
  const fetcher = useFetcher<typeof action>()
  const [target, setTarget] = useState<PrFilterTarget>('title')
  const [pattern, setPattern] = useState('')
  const errorId = useId()
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.ok) setPattern('')
  }, [fetcher.state, fetcher.data])
  const patternError =
    fetcher.state === 'idle'
      ? fetcher.data?.lastResult?.error?.pattern?.[0]
      : undefined

  return (
    <fetcher.Form method="post" className="space-y-1">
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
}) {
  const toggleFetcher = useFetcher()
  const deleteFetcher = useFetcher()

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
          onClick={() => {
            deleteFetcher.submit(
              { intent: 'confirm-delete', id: filter.id },
              { method: 'post' },
            )
          }}
          aria-label={m.pr_filters_delete_label({ pattern: filter.pattern })}
        >
          <TrashIcon size={14} aria-hidden />
        </Button>
        <ConfirmDialog
          title={m.pr_filters_delete_title()}
          desc={m.pr_filters_delete_confirm({ pattern: filter.pattern })}
          confirmText={m.common_delete()}
          destructive
          fetcher={deleteFetcher}
        >
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="id" value={filter.id} />
        </ConfirmDialog>
      </TableCell>
    </TableRow>
  )
}

export default function PrFiltersPage({
  loaderData: { filters },
}: Route.ComponentProps) {
  return (
    <ContentSection
      title={m.settings_nav_pr_filters()}
      desc={m.pr_filters_description()}
      fullWidth
    >
      <Stack gap="4">
        <AddFilterForm />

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
                  <FilterRow key={filter.id} filter={filter} />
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
