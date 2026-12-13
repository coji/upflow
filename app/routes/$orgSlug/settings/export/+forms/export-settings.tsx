import { FieldError } from '~/app/components/field-error'
import {
  getFormProps,
  getInputProps,
  getTextareaProps,
  useForm,
} from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import { Form, useActionData, useNavigation } from 'react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Input,
  Label,
  Stack,
  Textarea,
} from '~/app/components/ui'
import type { action } from '~/app/routes/$orgSlug/settings/export/index'
import { INTENTS, exportSettingsSchema as schema } from '../+schema'
import { m } from '~/app/paraglide/messages'

interface ExportSettingsProps {
  exportSetting?: {
    sheetId: string
    clientEmail: string
    hasPrivateKey: boolean
  }
}

export const ExportSettings = ({ exportSetting }: ExportSettingsProps) => {
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const isSubmitting =
    navigation.state === 'submitting' &&
    navigation.formData?.get('intent') === INTENTS.exportSettings
  const [form, { sheetId, clientEmail, privateKey }] = useForm({
    lastResult:
      (actionData?.intent === INTENTS.exportSettings &&
        actionData?.lastResult) ||
      undefined,
    defaultValue: exportSetting && {
      sheetId: exportSetting.sheetId,
      clientEmail: exportSetting.clientEmail,
    },
    onValidate: ({ formData }) => parseWithZod(formData, { schema }),
  })

  return (
    <Form method="POST" {...getFormProps(form)}>
      <Stack>
        <div className="space-y-1">
          <Label htmlFor={sheetId.id}>{m.export_sheet_id()}</Label>
          <Input {...getInputProps(sheetId, { type: 'text' })} />
          <p className="text-muted-foreground text-sm">
            {m.export_sheet_id_help()}
          </p>
          <FieldError field={sheetId} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={clientEmail.id}>{m.export_client_email()}</Label>
          <Input {...getInputProps(clientEmail, { type: 'text' })} />
          <FieldError field={clientEmail} />
        </div>

        <div className="space-y-1">
          <Label htmlFor={privateKey.id}>{m.export_private_key()}</Label>
          <Textarea
            {...getTextareaProps(privateKey)}
            autoComplete="off"
            spellCheck={false}
            placeholder={
              exportSetting?.hasPrivateKey
                ? m.export_private_key_set()
                : undefined
            }
          />
          <FieldError field={privateKey} />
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
            value={INTENTS.exportSettings}
            loading={isSubmitting}
          >
            {m.common_update()}
          </Button>
        </div>
      </Stack>
    </Form>
  )
}
