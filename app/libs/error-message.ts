import { m } from '~/app/paraglide/messages'
import { AppError } from './app-error'

/** 画面に出すエラー文。`AppError` 以外は中身を見せず、汎用の文にする */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.localize()
  return m.common_unexpected_error()
}

/**
 * Conform の `submission.reply()` に渡すエラー。`field` の付いた `AppError`
 * はその欄のエラーに、それ以外はフォーム全体のエラーにする。
 */
export function toErrorReply(error: unknown): {
  formErrors?: string[]
  fieldErrors?: Record<string, string[]>
} {
  const message = getErrorMessage(error)
  if (error instanceof AppError && error.field) {
    return { fieldErrors: { [error.field]: [message] } }
  }
  return { formErrors: [message] }
}

export function getErrorMessageForLog(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return 'Unknown error'
}
