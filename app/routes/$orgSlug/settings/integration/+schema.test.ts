import { parseWithZod } from '@conform-to/zod/v4'
import { describe, expect, test } from 'vitest'
import { INTENTS, integrationActionSchema } from './+schema'

const submit = (privateToken: string) => {
  const formData = new FormData()
  formData.set('intent', INTENTS.integrationSettings)
  formData.set('provider', 'github')
  formData.set('method', 'token')
  formData.set('privateToken', privateToken)
  return parseWithZod(formData, { schema: integrationActionSchema })
}

describe('saving a personal access token', () => {
  test.each(['', '   '])('a blank token %j is sent as no token', (token) => {
    const submission = submit(token)
    if (submission.status !== 'success') throw new Error('expected success')
    expect(submission.value).toMatchObject({ privateToken: '' })
  })

  test('a token is saved trimmed', () => {
    const submission = submit(' ghp_abc ')
    if (submission.status !== 'success') throw new Error('expected success')
    expect(submission.value).toMatchObject({ privateToken: 'ghp_abc' })
  })
})
