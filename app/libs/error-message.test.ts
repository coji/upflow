import { describe, expect, test } from 'vitest'
import { m } from '~/app/paraglide/messages'
import { AppError } from './app-error'
import {
  getErrorMessage,
  getErrorMessageForLog,
  toErrorReply,
} from './error-message'
import { runWithLocale } from './locale.server'

const cannotDeleteYourself = () =>
  new AppError((o) => m.gh_users_cannot_delete_yourself({}, o))

describe('getErrorMessage', () => {
  test('returns the AppError message', () => {
    expect(getErrorMessage(cannotDeleteYourself())).toBe(
      'Cannot delete yourself',
    )
  })

  test('localizes the AppError message when it is shown, not when it is thrown', async () => {
    const error = await runWithLocale('en', async () => cannotDeleteYourself())
    const shown = await runWithLocale('ja', async () => getErrorMessage(error))
    expect(shown).toBe('自分自身は削除できません')
    expect(error.message).toBe('Cannot delete yourself')
  })

  test('returns generic message for plain Error', () => {
    expect(getErrorMessage(new Error('SQLITE_CONSTRAINT: UNIQUE'))).toBe(
      'An unexpected error occurred',
    )
  })

  test('returns generic message for string error', () => {
    expect(getErrorMessage('some string error')).toBe(
      'An unexpected error occurred',
    )
  })

  test('returns generic message for unknown value', () => {
    expect(getErrorMessage(42)).toBe('An unexpected error occurred')
    expect(getErrorMessage(null)).toBe('An unexpected error occurred')
    expect(getErrorMessage(undefined)).toBe('An unexpected error occurred')
  })
})
describe('toErrorReply', () => {
  test("an AppError about one field becomes that field's error", () => {
    const error = new AppError(() => 'Taken', { field: 'name' })
    expect(toErrorReply(error)).toEqual({ fieldErrors: { name: ['Taken'] } })
  })

  test('other errors become form errors', () => {
    expect(toErrorReply(cannotDeleteYourself())).toEqual({
      formErrors: ['Cannot delete yourself'],
    })
    expect(toErrorReply(new Error('SQLITE_CONSTRAINT: UNIQUE'))).toEqual({
      formErrors: ['An unexpected error occurred'],
    })
  })
})

describe('getErrorMessageForLog', () => {
  test('returns Error message', () => {
    expect(getErrorMessageForLog(new Error('DB connection failed'))).toBe(
      'DB connection failed',
    )
  })

  test('returns AppError message', () => {
    expect(getErrorMessageForLog(new AppError(() => 'Business error'))).toBe(
      'Business error',
    )
  })

  test('returns string as-is', () => {
    expect(getErrorMessageForLog('raw string')).toBe('raw string')
  })

  test('returns fallback for unknown value', () => {
    expect(getErrorMessageForLog(42)).toBe('Unknown error')
    expect(getErrorMessageForLog(null)).toBe('Unknown error')
    expect(getErrorMessageForLog(undefined)).toBe('Unknown error')
  })
})
