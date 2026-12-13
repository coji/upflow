import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { runWithLocale } from './locale.server'
import { zodErrorMessage } from './zod-error-map'

const messagesOf = (schema: z.ZodType, input: unknown, locale: 'ja' | 'en') =>
  runWithLocale(locale, async () => {
    const result = schema.safeParse(input, { error: zodErrorMessage })
    return result.success ? [] : result.error.issues.map((i) => i.message)
  })

describe('zodErrorMessage', () => {
  test('an empty required field (Conform sends undefined) asks for input', async () => {
    const schema = z.object({ name: z.string().min(1) })
    expect(await messagesOf(schema, {}, 'ja')).toEqual(['入力してください'])
    expect(await messagesOf(schema, {}, 'en')).toEqual(['Required'])
    expect(await messagesOf(schema, { name: '' }, 'ja')).toEqual([
      '入力してください',
    ])
  })

  test('length, number and email issues are localized', async () => {
    expect(await messagesOf(z.string().max(3), 'abcd', 'ja')).toEqual([
      '3 文字以内で入力してください',
    ])
    expect(await messagesOf(z.number().min(1), 0, 'ja')).toEqual([
      '1 以上の数値を入力してください',
    ])
    expect(await messagesOf(z.email(), 'not-an-email', 'ja')).toEqual([
      'メールアドレスの形式で入力してください',
    ])
  })

  test('a select left unchosen asks to choose', async () => {
    const schema = z.object({ method: z.enum(['branch', 'tags']) })
    expect(await messagesOf(schema, {}, 'ja')).toEqual(['選んでください'])
    expect(await messagesOf(schema, {}, 'en')).toEqual(['Select an option'])
  })

  test('no issue falls back to the English default text', async () => {
    const schema = z.object({
      a: z.string(),
      b: z.enum(['x', 'y']),
      c: z.coerce.number().int(),
    })
    const messages = await messagesOf(schema, { a: 1, b: 'z', c: 'q' }, 'ja')
    expect(messages).toHaveLength(3)
    for (const message of messages) expect(message).not.toMatch(/Invalid/)
  })

  test('a message written on the schema wins', async () => {
    const schema = z.string().min(1, { error: () => 'custom' })
    expect(await messagesOf(schema, '', 'ja')).toEqual(['custom'])
  })
})
