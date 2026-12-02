import { AppError } from './app-error'

export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message
  return 'An unexpected error occurred'
}

export function getErrorMessageForLog(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return 'Unknown error'
}
