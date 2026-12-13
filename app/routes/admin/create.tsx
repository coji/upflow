import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { FieldError } from '~/app/components/field-error'
import { parseWithZod } from '@conform-to/zod/v4'
import { Form, href, Link, redirect, useNavigation } from 'react-router'
import { z } from 'zod'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  HStack,
  Input,
  Label,
  Stack,
} from '~/app/components/ui'
import {
  PageHeader,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import { requireSuperAdmin } from '~/app/services/auth.server'
import { getErrorMessage } from '~/app/libs/error-message'
import {
  createOrganization,
  OrganizationSlugError,
} from './+create/mutations.server'
import type { Route } from './+types/create'
import { m } from '~/app/paraglide/messages'

export const handle = { breadcrumb: () => ({ label: m.admin_create_org() }) }

export const schema = z.object({
  organizationSlug: z
    .string()
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
      error: () => m.admin_slug_invalid(),
    }),
  organizationName: z.string().min(1).max(40),
})

export const action = async ({ request }: Route.ActionArgs) => {
  const { user } = await requireSuperAdmin(request)
  const submission = await parseWithZod(await request.formData(), { schema })
  if (submission.status !== 'success') {
    return { lastResult: submission.reply() }
  }

  try {
    const { organization } = await createOrganization({
      ...submission.value,
      creatorUserId: user.id,
    })
    return redirect(href('/:orgSlug', { orgSlug: organization.slug }))
  } catch (e) {
    const message = getErrorMessage(e)
    if (e instanceof OrganizationSlugError) {
      return {
        lastResult: submission.reply({
          fieldErrors: { organizationSlug: [message] },
        }),
      }
    }
    console.error('Failed to create organization:', e)
    return {
      lastResult: submission.reply({
        formErrors: [message],
      }),
    }
  }
}

const OrganizationNewPage = ({ actionData }: Route.ComponentProps) => {
  const navigation = useNavigation()
  const isSubmitting = navigation.state === 'submitting'
  const [form, { organizationSlug, organizationName }] = useForm({
    lastResult: actionData?.lastResult,
    onValidate: ({ formData }) => parseWithZod(formData, { schema }),
  })

  return (
    <div className="mx-auto w-full max-w-md">
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>{m.admin_create_title()}</PageHeaderTitle>
        </PageHeaderHeading>
      </PageHeader>
      <Form method="POST" {...getFormProps(form)}>
        <Stack gap="4">
          <div className="space-y-1">
            <Label htmlFor={organizationName.id}>{m.admin_org_name()}</Label>
            <Input
              autoFocus
              {...getInputProps(organizationName, { type: 'text' })}
            />
            <FieldError field={organizationName} />
          </div>

          <div className="space-y-1">
            <Label htmlFor={organizationSlug.id}>{m.admin_slug()}</Label>
            <Input
              placeholder="my-team"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              {...getInputProps(organizationSlug, { type: 'text' })}
            />
            <p className="text-muted-foreground text-xs">
              URL: /{organizationSlug.value || 'my-team'}
            </p>
            <FieldError field={organizationSlug} />
          </div>

          {form.errors && (
            <Alert variant="destructive">
              <AlertTitle>{m.admin_error()}</AlertTitle>
              <AlertDescription>{form.errors?.join(', ')}</AlertDescription>
            </Alert>
          )}

          <HStack>
            <Button type="submit" loading={isSubmitting}>
              {m.admin_create()}
            </Button>
            <Button
              type="button"
              variant="ghost"
              render={<Link to={href('/admin')} />}
            >
              {m.common_cancel()}
            </Button>
          </HStack>
        </Stack>
      </Form>
    </div>
  )
}
export default OrganizationNewPage
