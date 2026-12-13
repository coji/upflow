import { FieldError } from '~/app/components/field-error'
import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import { CopyIcon, FileJsonIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Form, useActionData, useNavigation } from 'react-router'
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
import { toast } from '~/app/components/ui/toaster'
import type { action } from '~/app/routes/$orgSlug/settings/export/index'
import { parseServiceAccountKey } from '../+functions/service-account-key'
import { INTENTS, exportSettingsSchema as schema } from '../+schema'
import { m } from '~/app/paraglide/messages'

interface ExportSettingsProps {
  exportSetting?: {
    sheetId: string
    clientEmail: string
    hasPrivateKey: boolean
  }
}

/** The address the sheet must be shared with, from the key being entered or the saved one */
function ShareAddress({ email }: { email: string | null }) {
  return (
    <div className="bg-muted/50 space-y-1 rounded-md border p-3 text-sm">
      <p className="font-medium">{m.export_share_title()}</p>
      {email ? (
        <>
          <p className="text-muted-foreground">
            {m.export_share_instruction()}
          </p>
          <HStack className="flex-wrap gap-2">
            <code className="bg-background rounded border px-2 py-1 break-all">
              {email}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(email).then(
                  () => toast.success(m.export_copied()),
                  () => toast.error(m.export_copy_failed()),
                )
              }}
            >
              <CopyIcon className="size-4" />
              {m.export_copy_email()}
            </Button>
          </HStack>
        </>
      ) : (
        <p className="text-muted-foreground">{m.export_share_pending()}</p>
      )}
    </div>
  )
}

export const ExportSettings = ({ exportSetting }: ExportSettingsProps) => {
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const isSubmitting =
    navigation.state === 'submitting' &&
    navigation.formData?.get('intent') === INTENTS.exportSettings
  const [form, { sheetId, serviceAccountKey }] = useForm({
    lastResult:
      (actionData?.intent === INTENTS.exportSettings &&
        actionData?.lastResult) ||
      undefined,
    defaultValue: exportSetting && { sheetId: exportSetting.sheetId },
    onValidate: ({ formData }) => parseWithZod(formData, { schema }),
    shouldValidate: 'onBlur',
    // Once a field shows an error, clear it as soon as it is fixed. Waiting
    // for blur would drop the message only when Save is pressed, which moves
    // the button out from under the pointer and loses the click.
    shouldRevalidate: 'onInput',
  })
  const keyInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [enteredEmail, setEnteredEmail] = useState<string | null>(null)

  const readKey = (text: string) => {
    setEnteredEmail(parseServiceAccountKey(text)?.clientEmail ?? null)
  }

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
          <Label htmlFor={serviceAccountKey.id}>{m.export_key()}</Label>
          <HStack className="items-start gap-2">
            {/* A secret: masked, and kept out of autofill and spell check */}
            <Input
              {...getInputProps(serviceAccountKey, { type: 'password' })}
              ref={keyInput}
              autoComplete="off"
              spellCheck={false}
              placeholder={
                exportSetting?.hasPrivateKey ? m.export_key_set() : undefined
              }
              onChange={(e) => readKey(e.target.value)}
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => fileInput.current?.click()}
            >
              <FileJsonIcon className="size-4" />
              {m.export_key_choose_file()}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file || !keyInput.current) return
                const text = await file.text()
                keyInput.current.value = text
                readKey(text)
                form.validate({ name: serviceAccountKey.name })
              }}
            />
          </HStack>
          <p className="text-muted-foreground text-sm">{m.export_key_help()}</p>
          <FieldError field={serviceAccountKey} />
        </div>

        <ShareAddress
          email={enteredEmail ?? exportSetting?.clientEmail ?? null}
        />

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
            {m.common_save()}
          </Button>
        </div>
      </Stack>
    </Form>
  )
}
