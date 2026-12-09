import { m } from '~/app/paraglide/messages'
import { AppError } from './app-error'

/** 画面に出すエラー文。`AppError` 以外は中身を見せず、汎用の文にする */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.localize()
  return m.common_unexpected_error()
}

export function getErrorMessageForLog(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return 'Unknown error'
}
