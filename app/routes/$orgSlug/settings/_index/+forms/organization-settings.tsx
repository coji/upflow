import { FieldError } from '~/app/components/field-error'
import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import { Form, useActionData, useNavigation } from 'react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  HStack,
  Input,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
  Switch,
} from '~/app/components/ui'
import { DEFAULT_TIMEZONE } from '~/app/libs/constants'
import type { action } from '~/app/routes/$orgSlug/settings/_index/index'
import { INTENTS, organizationSettingsSchema as schema } from '../+schema'
import { m } from '~/app/paraglide/messages'

const timezones = Intl.supportedValuesOf('timeZone')

export const OrganizationSettings = ({
  organization,
  organizationSetting,
}: {
  organization: {
    name: string
  }
  organizationSetting: {
    releaseDetectionMethod: string
    releaseDetectionKey: string
    isActive: number
    timezone: string
    language: string
    durationBasis: string
  }
}) => {
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const isSubmitting =
    navigation.state === 'submitting' &&
    navigation.formData?.get('intent') === INTENTS.organizationSettings
  const [form, fields] = useForm({
    lastResult:
      (actionData?.intent === INTENTS.organizationSettings &&
        actionData?.lastResult) ||
      undefined,
    defaultValue: {
      name: organization.name,
      releaseDetectionMethod: organizationSetting?.releaseDetectionMethod,
      releaseDetectionKey: organizationSetting?.releaseDetectionKey,
      isActive: organizationSetting?.isActive ? '1' : undefined,
      timezone: organizationSetting?.timezone ?? DEFAULT_TIMEZONE,
      language: organizationSetting?.language,
      durationBasis: organizationSetting?.durationBasis,
    },
    onValidate: ({ formData }) => parseWithZod(formData, { schema }),
  })

  return (
    <Form method="POST" {...getFormProps(form)}>
      <Stack>
        <div className="space-y-1">
          <Label htmlFor={fields.name.id}>{m.general_org_name()}</Label>
          <Input {...getInputProps(fields.name, { type: 'text' })} />
          <FieldError field={fields.name} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fields.releaseDetectionMethod.id}>
            {m.general_release_method()}
          </Label>
          <Select
            name={fields.releaseDetectionMethod.name}
            defaultValue={fields.releaseDetectionMethod.initialValue}
          >
            <SelectTrigger
              id={fields.releaseDetectionMethod.id}
              aria-invalid={!fields.releaseDetectionMethod.valid || undefined}
              aria-describedby={
                fields.releaseDetectionMethod.valid
                  ? undefined
                  : fields.releaseDetectionMethod.errorId
              }
              className="w-full"
            >
              <SelectValue placeholder={m.general_select_method()} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="branch">{m.common_branch()}</SelectItem>
                <SelectItem value="tags">{m.common_tags()}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldError field={fields.releaseDetectionMethod} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fields.releaseDetectionKey.id}>
            {m.general_release_key()}
          </Label>
          <Input
            {...getInputProps(fields.releaseDetectionKey, {
              type: 'text',
            })}
          />
          <p className="text-muted-foreground text-sm">
            {m.general_release_key_help()}
          </p>
          <FieldError field={fields.releaseDetectionKey} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fields.timezone.id}>{m.general_timezone()}</Label>
          <Select
            name={fields.timezone.name}
            defaultValue={fields.timezone.initialValue}
          >
            <SelectTrigger
              id={fields.timezone.id}
              aria-invalid={!fields.timezone.valid || undefined}
              aria-describedby={
                fields.timezone.valid ? undefined : fields.timezone.errorId
              }
              className="w-full"
            >
              <SelectValue placeholder={m.general_select_timezone()} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {timezones.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-sm">
            {m.general_timezone_description()}
          </p>
          <FieldError field={fields.timezone} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fields.durationBasis.id}>
            {m.general_duration_basis()}
          </Label>
          <Select
            name={fields.durationBasis.name}
            defaultValue={fields.durationBasis.initialValue}
          >
            <SelectTrigger
              id={fields.durationBasis.id}
              aria-invalid={!fields.durationBasis.valid || undefined}
              aria-describedby={
                fields.durationBasis.valid
                  ? undefined
                  : fields.durationBasis.errorId
              }
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="business">
                  {m.general_duration_basis_business()}
                </SelectItem>
                <SelectItem value="calendar">
                  {m.general_duration_basis_calendar()}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-sm">
            {m.general_duration_basis_description()}
          </p>
          <FieldError field={fields.durationBasis} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={fields.language.id}>
            {m.settings_language_label()}
          </Label>
          <Select
            name={fields.language.name}
            defaultValue={fields.language.initialValue}
          >
            <SelectTrigger
              id={fields.language.id}
              aria-invalid={!fields.language.valid || undefined}
              aria-describedby={
                fields.language.valid ? undefined : fields.language.errorId
              }
              className="w-full"
            >
              <SelectValue placeholder={m.settings_language_placeholder()} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="ja">日本語</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-sm">
            {m.settings_language_description()}
          </p>
          <FieldError field={fields.language} />
        </div>

        <div className="space-y-1">
          <HStack>
            <Label htmlFor={fields.isActive.id}>
              {m.general_scheduled_sync()}
            </Label>
            <Switch
              name={fields.isActive.name}
              id={fields.isActive.id}
              defaultChecked={fields.isActive.initialValue === '1'}
            />
          </HStack>
          <p className="text-muted-foreground text-sm">
            {m.general_scheduled_sync_description()}
          </p>
          <FieldError field={fields.isActive} />
        </div>

        {form.errors && (
          <Alert variant="destructive">
            <AlertTitle>{m.common_system_error()}</AlertTitle>
            <AlertDescription>{form.errors}</AlertDescription>
          </Alert>
        )}

        <div>
          <Button
            type="submit"
            name="intent"
            value={INTENTS.organizationSettings}
            loading={isSubmitting}
          >
            {m.common_update()}
          </Button>
        </div>
      </Stack>
    </Form>
  )
}
