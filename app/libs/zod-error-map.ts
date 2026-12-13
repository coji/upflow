import { z } from 'zod'
import { m } from '~/app/paraglide/messages'

type Issue = z.core.$ZodRawIssue

const isEmpty = (input: unknown) =>
  input === undefined || input === null || input === ''

/**
 * zod の既定の英語メッセージ ("Invalid input: expected string, received
 * undefined" など) の代わりに、画面の言語で出す検証メッセージ。スキーマに
 * `{ error }` を書いた項目はそちらが優先される。
 *
 * Conform は空の入力欄を undefined として渡すので、必須の欄を空で送ると
 * `invalid_type` になる。これを「入力してください」として扱う。
 */
export function zodErrorMessage(issue: Issue): string {
  switch (issue.code) {
    case 'invalid_type':
      if (isEmpty(issue.input)) return m.validation_required()
      if (issue.expected === 'number' || issue.expected === 'int') {
        return m.validation_number()
      }
      return m.validation_invalid()
    case 'invalid_value':
      // z.enum の select を選ばずに送ったとき
      if (isEmpty(issue.input)) return m.validation_select()
      return m.validation_invalid()
    case 'too_small':
      if (issue.origin === 'string') {
        return Number(issue.minimum) <= 1
          ? m.validation_required()
          : m.validation_too_short({ minimum: Number(issue.minimum) })
      }
      if (issue.origin === 'number') {
        return m.validation_number_min({ minimum: Number(issue.minimum) })
      }
      return m.validation_invalid()
    case 'too_big':
      if (issue.origin === 'string') {
        return m.validation_too_long({ maximum: Number(issue.maximum) })
      }
      if (issue.origin === 'number') {
        return m.validation_number_max({ maximum: Number(issue.maximum) })
      }
      return m.validation_invalid()
    case 'invalid_format':
      if (issue.format === 'email') return m.validation_email()
      return m.validation_invalid()
    default:
      return m.validation_invalid()
  }
}

/** app/root.tsx で 1 回呼ぶ。root はサーバーでもブラウザでもどの route より先に読まれる */
export function installZodErrorMap() {
  z.config({ customError: zodErrorMessage })
}
