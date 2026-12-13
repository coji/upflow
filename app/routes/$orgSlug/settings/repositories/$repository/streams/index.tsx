import { zx } from '@coji/zodix/v4'
import { parseWithZod } from '@conform-to/zod/v4'
import { PencilIcon, PlusIcon, TrashIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, data, href, useFetcher } from 'react-router'
import { dataWithError, dataWithSuccess } from 'remix-toast'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { ConfirmDialog } from '~/app/components/confirm-dialog'
import {
  Badge,
  Button,
  HStack,
  Input,
  Label,
  Stack,
  Textarea,
} from '~/app/components/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/app/components/ui/dialog'
import {
  NativeSelect,
  NativeSelectOption,
} from '~/app/components/ui/native-select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/app/components/ui/table'
import { getErrorMessage, toErrorReply } from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import ContentSection from '~/app/routes/$orgSlug/settings/+components/content-section'
import { requireOrgAdmin } from '~/app/services/auth.server'
import { compileTagPattern } from '~/app/libs/tag-pattern'
import { getRepository } from '../queries.server'
import {
  createReleaseStream,
  deleteReleaseStream,
  updateReleaseStream,
} from './+functions/mutations.server'
import {
  listReleaseStreams,
  listUnassignedPullRequests,
  previewReleaseStream,
  type ReleaseStreamPreview,
} from './+functions/queries.server'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'

export const handle = { breadcrumb: () => ({ label: m.streams_title() }) }

const streamShape = {
  detectionMethod: z.enum(['branch', 'tags']),
  detectionKey: z
    .string()
    .trim()
    .min(1, { error: () => m.streams_error_key_required() }),
  pathFilter: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : null)),
}

const saveShape = {
  name: z
    .string()
    .trim()
    .min(1, { error: () => m.streams_error_name_required() })
    .max(50),
  displayOrder: z.coerce.number().int().min(0).default(0),
}

const checkTagPattern = (
  v: { detectionMethod: 'branch' | 'tags'; detectionKey: string },
  ctx: z.RefinementCtx,
) => {
  if (v.detectionMethod === 'tags' && !compileTagPattern(v.detectionKey)) {
    ctx.addIssue({
      code: 'custom',
      path: ['detectionKey'],
      message: m.streams_error_invalid_pattern(),
    })
  }
}

const actionSchema = z.discriminatedUnion('intent', [
  z
    .object({ intent: z.literal('add'), ...saveShape, ...streamShape })
    .superRefine(checkTagPattern),
  z
    .object({
      intent: z.literal('update'),
      id: z.string().min(1),
      ...saveShape,
      ...streamShape,
    })
    .superRefine(checkTagPattern),
  z.object({ intent: z.literal('confirm-delete'), id: z.string().min(1) }),
  z.object({ intent: z.literal('delete'), id: z.string().min(1) }),
  z
    .object({ intent: z.literal('preview'), ...streamShape })
    .superRefine(checkTagPattern),
])

export const loader = async ({ params, context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })
  const repository = await getRepository(organization.id, repositoryId)
  if (!repository) {
    throw new Response(m.not_found_repository(), { status: 404 })
  }
  const streams = await listReleaseStreams(organization.id, repositoryId)
  const unassigned = await listUnassignedPullRequests(
    organization.id,
    repositoryId,
    streams.map((s) => s.pathFilter),
  )
  return { organization, repository, streams, unassigned }
}

export const action = async ({
  request,
  params,
  context,
}: Route.ActionArgs) => {
  const { organization, membership } = context.get(orgContext)
  const { repository: repositoryId } = zx.parseParams(params, {
    repository: z.string(),
  })
  requireOrgAdmin(membership, organization.slug)
  const repository = await getRepository(organization.id, repositoryId)
  if (!repository) {
    throw new Response(m.not_found_repository(), { status: 404 })
  }
  const formData = await request.formData()
  const submission = parseWithZod(formData, { schema: actionSchema })
  if (submission.status !== 'success') {
    return data(
      { ok: false, lastResult: submission.reply(), preview: null },
      { status: 400 },
    )
  }

  const fail = (e: unknown, shouldConfirm = false) => {
    const message = getErrorMessage(e)
    return dataWithError(
      {
        ok: false,
        lastResult: submission.reply(toErrorReply(e)),
        preview: null,
        shouldConfirm,
      },
      { message },
    )
  }

  return match(submission.value)
    .with({ intent: 'preview' }, async (input) => {
      const preview = await previewReleaseStream(
        organization.id,
        repositoryId,
        input,
      )
      return data({ ok: true, lastResult: null, preview })
    })
    .with({ intent: 'add' }, async ({ intent: _intent, ...input }) => {
      try {
        await createReleaseStream(organization.id, repositoryId, input)
      } catch (e) {
        return fail(e)
      }
      return dataWithSuccess(
        { ok: true, lastResult: null, preview: null },
        { message: m.streams_saved() },
      )
    })
    .with({ intent: 'update' }, async ({ intent: _intent, id, ...input }) => {
      try {
        await updateReleaseStream(organization.id, repositoryId, id, input)
      } catch (e) {
        return fail(e)
      }
      return dataWithSuccess(
        { ok: true, lastResult: null, preview: null },
        { message: m.streams_saved() },
      )
    })
    .with({ intent: 'confirm-delete' }, () =>
      data({ ok: false, lastResult: null, preview: null, shouldConfirm: true }),
    )
    .with({ intent: 'delete' }, async ({ id }) => {
      try {
        await deleteReleaseStream(organization.id, repositoryId, id)
      } catch (e) {
        return fail(e, true)
      }
      return dataWithSuccess(
        { ok: true, lastResult: null, preview: null },
        { message: m.streams_deleted() },
      )
    })
    .exhaustive()
}

type Stream = Route.ComponentProps['loaderData']['streams'][number]

const splitPathFilter = (pathFilter: string | null) =>
  (pathFilter ?? '')
    .split(/[\n,]/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)

const methodLabel = (method: string) =>
  method === 'tags' ? m.common_tags() : m.common_branch()

function StreamPreview({ preview }: { preview: ReleaseStreamPreview }) {
  return (
    <Stack className="bg-muted/50 rounded-md border p-3 text-sm">
      {preview.tags &&
        (preview.tags.matchedCount === null ? (
          <p className="text-muted-foreground">{m.streams_preview_no_tags()}</p>
        ) : (
          <div className="space-y-1">
            <p className="tabular-nums">
              {m.streams_preview_tags({ count: preview.tags.matchedCount })}
            </p>
            {preview.tags.latest.length > 0 && (
              <ul className="text-muted-foreground list-inside list-disc">
                {preview.tags.latest.map((t) => (
                  <li key={t.name}>
                    <code>{t.name}</code>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      {preview.branch && (
        <p className="tabular-nums">
          {m.streams_preview_branch({ count: preview.branch.mergedCount })}
        </p>
      )}
      <div className="space-y-1">
        <p className="tabular-nums">
          {preview.paths.scanned === 0
            ? m.streams_preview_no_prs()
            : m.streams_preview_paths({
                count: preview.paths.matchedCount,
                scanned: preview.paths.scanned,
              })}
        </p>
        {preview.paths.samples.length > 0 && (
          <ul className="text-muted-foreground list-inside list-disc">
            {preview.paths.samples.map((p) => (
              <li key={p.number}>
                #{p.number} {p.title}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Stack>
  )
}

function StreamFormDialog({
  stream,
  open,
  onOpenChange,
}: {
  stream: Stream | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const saveFetcher = useFetcher<typeof action>()
  const previewFetcher = useFetcher<typeof action>()
  const formId = stream ? `stream-form-${stream.id}` : 'stream-form-new'
  const [method, setMethod] = useState(stream?.detectionMethod ?? 'tags')
  const errors = saveFetcher.data?.lastResult?.error
  const previewErrors = previewFetcher.data?.lastResult?.error
  const fieldError = (name: string) =>
    errors?.[name]?.join(', ') ?? previewErrors?.[name]?.join(', ')
  const isSaving = saveFetcher.state !== 'idle'

  if (saveFetcher.state === 'idle' && saveFetcher.data?.ok && open) {
    queueMicrotask(() => {
      saveFetcher.reset()
      onOpenChange(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {stream ? m.streams_edit_title() : m.streams_add_title()}
          </DialogTitle>
          <DialogDescription>{m.streams_form_description()}</DialogDescription>
        </DialogHeader>
        <saveFetcher.Form method="POST" id={formId}>
          <input
            type="hidden"
            name="intent"
            value={stream ? 'update' : 'add'}
          />
          {stream && <input type="hidden" name="id" value={stream.id} />}
          <Stack>
            <fieldset className="space-y-1">
              <Label htmlFor={`${formId}-name`}>{m.streams_col_name()}</Label>
              <Input
                id={`${formId}-name`}
                name="name"
                defaultValue={stream?.name ?? ''}
              />
              <div className="text-destructive text-sm">
                {fieldError('name')}
              </div>
            </fieldset>
            <HStack className="items-start">
              <fieldset className="space-y-1">
                <Label htmlFor={`${formId}-method`}>
                  {m.repos_col_method()}
                </Label>
                <NativeSelect
                  id={`${formId}-method`}
                  name="detectionMethod"
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as 'branch' | 'tags')
                  }
                >
                  <NativeSelectOption value="tags">
                    {m.common_tags()}
                  </NativeSelectOption>
                  <NativeSelectOption value="branch">
                    {m.common_branch()}
                  </NativeSelectOption>
                </NativeSelect>
              </fieldset>
              <fieldset className="flex-1 space-y-1">
                <Label htmlFor={`${formId}-key`}>
                  {method === 'tags'
                    ? m.streams_key_tags()
                    : m.streams_key_branch()}
                </Label>
                <Input
                  id={`${formId}-key`}
                  name="detectionKey"
                  defaultValue={stream?.detectionKey ?? ''}
                  placeholder={method === 'tags' ? '^api/' : 'production'}
                />
                <div className="text-destructive text-sm">
                  {fieldError('detectionKey')}
                </div>
              </fieldset>
            </HStack>
            <fieldset className="space-y-1">
              <Label htmlFor={`${formId}-paths`}>
                {m.streams_col_path_filter()}
              </Label>
              <Textarea
                id={`${formId}-paths`}
                name="pathFilter"
                rows={3}
                defaultValue={stream?.pathFilter ?? ''}
                placeholder={'apps/web/**\npackages/ui/**'}
              />
              <p className="text-muted-foreground text-sm">
                {m.streams_path_filter_help()}
              </p>
            </fieldset>
            <fieldset className="space-y-1">
              <Label htmlFor={`${formId}-order`}>
                {m.streams_col_display_order()}
              </Label>
              <Input
                id={`${formId}-order`}
                name="displayOrder"
                type="number"
                min={0}
                className="w-24"
                defaultValue={stream?.displayOrder ?? 0}
              />
            </fieldset>
            {errors?.['']?.length ? (
              <p className="text-destructive text-sm">
                {errors[''].join(', ')}
              </p>
            ) : null}
            {previewFetcher.data?.preview && (
              <StreamPreview preview={previewFetcher.data.preview} />
            )}
          </Stack>
        </saveFetcher.Form>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            loading={previewFetcher.state !== 'idle'}
            onClick={() => {
              const form = document.getElementById(formId)
              if (!(form instanceof HTMLFormElement)) return
              const formData = new FormData(form)
              formData.set('intent', 'preview')
              previewFetcher.submit(formData, { method: 'POST' })
            }}
          >
            {m.streams_preview()}
          </Button>
          <Button type="submit" form={formId} loading={isSaving}>
            {m.common_save()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StreamActions({ stream }: { stream: Stream }) {
  const [editing, setEditing] = useState(false)
  const deleteFetcher = useFetcher<typeof action>()
  return (
    <>
      <HStack className="justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={m.common_edit()}
          onClick={() => setEditing(true)}
        >
          <PencilIcon className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={m.common_delete()}
          onClick={() =>
            deleteFetcher.submit(
              { intent: 'confirm-delete', id: stream.id },
              { method: 'POST' },
            )
          }
        >
          <TrashIcon className="h-4 w-4" />
        </Button>
      </HStack>
      <StreamFormDialog
        stream={stream}
        open={editing}
        onOpenChange={setEditing}
      />
      <ConfirmDialog
        title={m.streams_delete_title()}
        desc={m.streams_delete_confirm({ name: stream.name })}
        confirmText={m.common_delete()}
        destructive
        fetcher={deleteFetcher}
      >
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="id" value={stream.id} />
      </ConfirmDialog>
    </>
  )
}

function PathFilters({ stream }: { stream: Stream }) {
  const patterns = splitPathFilter(stream.pathFilter)
  if (patterns.length === 0) {
    return (
      <span className="text-muted-foreground text-sm">
        {m.streams_all_files()}
      </span>
    )
  }
  return (
    <ul className="space-y-0.5">
      {patterns.map((pattern) => (
        <li key={pattern}>
          <code className="text-sm break-all">{pattern}</code>
        </li>
      ))}
    </ul>
  )
}

function StreamDetection({ stream }: { stream: Stream }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Badge variant="outline">{methodLabel(stream.detectionMethod)}</Badge>
      <code className="text-sm break-all">{stream.detectionKey}</code>
    </span>
  )
}

function StreamRow({ stream }: { stream: Stream }) {
  return (
    <TableRow>
      <TableCell className="font-medium">{stream.name}</TableCell>
      <TableCell>
        <Badge variant="outline">{methodLabel(stream.detectionMethod)}</Badge>
      </TableCell>
      <TableCell>
        <code className="text-sm">{stream.detectionKey}</code>
      </TableCell>
      <TableCell className="max-w-64">
        <PathFilters stream={stream} />
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {Number(stream.assignedCount)}
      </TableCell>
      <TableCell className="text-right">
        <StreamActions stream={stream} />
      </TableCell>
    </TableRow>
  )
}

/** A stream on phones: the name and actions, then each setting on its own line */
function StreamCard({ stream }: { stream: Stream }) {
  return (
    <li className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 font-medium break-words">{stream.name}</span>
        <StreamActions stream={stream} />
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground text-xs leading-5">
          {m.repos_col_method()}
        </dt>
        <dd className="min-w-0">
          <StreamDetection stream={stream} />
        </dd>
        <dt className="text-muted-foreground text-xs leading-5">
          {m.streams_col_path_filter()}
        </dt>
        <dd className="min-w-0">
          <PathFilters stream={stream} />
        </dd>
        <dt className="text-muted-foreground text-xs leading-5">
          {m.streams_col_assigned()}
        </dt>
        <dd className="tabular-nums">{Number(stream.assignedCount)}</dd>
      </dl>
    </li>
  )
}

export default function ReleaseStreamsPage({
  loaderData: { organization, repository, streams, unassigned },
}: Route.ComponentProps) {
  const [adding, setAdding] = useState(false)
  return (
    <Stack gap="6" className="min-w-0 flex-1">
      <ContentSection
        level={2}
        title={m.streams_title()}
        desc={m.streams_description()}
        fullWidth
      >
        <Stack>
          <div className="flex justify-end">
            <Button onClick={() => setAdding(true)}>
              <PlusIcon />
              {m.streams_add()}
            </Button>
          </div>
          <ul className="divide-y rounded-md border sm:hidden">
            {streams.length === 0 ? (
              <li className="text-muted-foreground p-6 text-center text-sm">
                {m.streams_empty()}
              </li>
            ) : (
              streams.map((stream) => (
                <StreamCard key={stream.id} stream={stream} />
              ))
            )}
          </ul>
          <div className="hidden rounded-md border sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{m.streams_col_name()}</TableHead>
                  <TableHead>{m.repos_col_method()}</TableHead>
                  <TableHead>{m.repos_col_key()}</TableHead>
                  <TableHead>{m.streams_col_path_filter()}</TableHead>
                  <TableHead className="text-right">
                    {m.streams_col_assigned()}
                  </TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {streams.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-muted-foreground text-center"
                    >
                      {m.streams_empty()}
                    </TableCell>
                  </TableRow>
                ) : (
                  streams.map((stream) => (
                    <StreamRow key={stream.id} stream={stream} />
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">
              {m.streams_apply_note()}{' '}
              <Link
                className="underline"
                to={href('/:orgSlug/settings/data-management', {
                  orgSlug: organization.slug,
                })}
              >
                {m.settings_nav_data_management()}
              </Link>
            </p>
          </div>
          <StreamFormDialog
            key={adding ? 'open' : 'closed'}
            stream={null}
            open={adding}
            onOpenChange={setAdding}
          />
        </Stack>
      </ContentSection>

      {unassigned.count > 0 && (
        <ContentSection
          level={2}
          title={m.streams_unassigned_title()}
          desc={m.streams_unassigned_description({
            count: unassigned.count,
            scanned: unassigned.scanned,
          })}
          fullWidth
        >
          {unassigned.pulls.length > 0 && (
            <ul className="space-y-1 text-sm">
              {unassigned.pulls.map((p) => (
                <li key={p.number}>
                  <Link
                    className="text-muted-foreground tabular-nums underline-offset-2 hover:underline"
                    to={href(
                      '/:orgSlug/settings/repositories/:repository/:pull',
                      {
                        orgSlug: organization.slug,
                        repository: repository.id,
                        pull: String(p.number),
                      },
                    )}
                  >
                    #{p.number}
                  </Link>{' '}
                  {p.title}
                </li>
              ))}
            </ul>
          )}
        </ContentSection>
      )}
    </Stack>
  )
}
