import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import { useState } from 'react'
import { Form, href, Link, useActionData, useNavigation } from 'react-router'
import { Button, HStack, Input, Label, Stack } from '~/app/components/ui'
import { useTimezone } from '~/app/hooks/use-timezone'
import { formatDate } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { getLocale } from '~/app/libs/locale'
import type { action } from '~/app/routes/$orgSlug/settings/danger/index'
import {
  createDeleteOrganizationSchema,
  INTENTS,
  isDeleteConfirmed,
} from '../+schema'
import { m } from '~/app/paraglide/messages'

interface DeleteOrganizationProps {
  organization: {
    id: string
    name: string
    slug: string
    createdAt: string
  }
}
export const DeleteOrganization = ({
  organization,
}: DeleteOrganizationProps) => {
  const timezone = useTimezone()
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const [typed, setTyped] = useState('')
  const isSubmitting =
    navigation.state === 'submitting' &&
    navigation.formData?.get('intent') === INTENTS.deleteOrganization
  const [form, { confirm }] = useForm({
    lastResult:
      (actionData?.intent === INTENTS.deleteOrganization &&
        actionData.lastResult) ||
      undefined,
    onValidate: ({ formData }) =>
      parseWithZod(formData, {
        schema: createDeleteOrganizationSchema(organization.slug),
      }),
    shouldValidate: 'onBlur',
    // Once a field shows an error, clear it as soon as it is fixed. Waiting
    // for blur would drop the message only when Save is pressed, which moves
    // the button out from under the pointer and loses the click.
    shouldRevalidate: 'onInput',
  })

  return (
    <Stack gap="6">
      <div className="space-y-2">
        <h3 className="font-medium">{m.danger_delete_title()}</h3>
        <p className="text-sm">{m.danger_delete_consequence()}</p>
        <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
          <li>{m.danger_delete_item_data()}</li>
          <li>{m.danger_delete_item_settings()}</li>
          <li>{m.danger_delete_item_members()}</li>
        </ul>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{m.danger_name()}</dt>
        <dd>{organization.name}</dd>
        <dt className="text-muted-foreground">{m.danger_slug()}</dt>
        <dd className="font-mono">{organization.slug}</dd>
        <dt className="text-muted-foreground">{m.danger_created_at()}</dt>
        <dd className="tabular-nums">
          {formatDate(
            dayjs.utc(organization.createdAt).tz(timezone),
            'fullDateTime',
            getLocale(),
          )}
        </dd>
      </dl>

      <Form method="POST" {...getFormProps(form)} className="space-y-1">
        <input type="hidden" name="organizationId" value={organization.id} />
        <Label htmlFor={confirm.id}>
          {m.danger_confirm_label({ slug: organization.slug })}
        </Label>
        <Input
          {...getInputProps(confirm, { type: 'text' })}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
        />
        <div id={confirm.errorId} className="text-destructive text-sm">
          {confirm.errors}
        </div>
      </Form>

      <HStack>
        <Button
          type="submit"
          disabled={!isDeleteConfirmed(typed, organization.slug)}
          variant="destructive"
          form={form.id}
          name="intent"
          value={INTENTS.deleteOrganization}
          loading={isSubmitting}
        >
          {m.danger_delete_button()}
        </Button>

        <Button
          variant="ghost"
          render={
            <Link
              to={href('/:orgSlug/settings', { orgSlug: organization.slug })}
            />
          }
        >
          {m.common_cancel()}
        </Button>
      </HStack>
    </Stack>
  )
}
