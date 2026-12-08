import { describe, expect, test, vi } from 'vitest'
import {
  buildSizeDecisionRequest,
  buildSizeQuestions,
  classifyDecisionsError,
  DecisionsApiError,
  requestSizeDecisions,
  SIZES,
} from './decisions'

const pr = {
  number: 1,
  repositoryId: 'repo',
  title: 'Add login',
  author: 'alice',
  body: null,
  sourceBranch: 'feature',
  targetBranch: 'main',
  additions: 10,
  deletions: 1,
  changedFiles: 2,
  files: [],
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status })

describe('buildSizeQuestions', () => {
  test('asks size three ways plus the yes/no checks, within API limits', () => {
    const q = buildSizeQuestions()
    expect(Object.keys(q).sort()).toEqual(
      [
        'is_mechanical',
        'is_release',
        'risk_auth',
        'risk_db_schema_migration',
        'risk_external_api',
        'risk_payment_billing',
        'risk_security',
        'size_choice',
        'size_score_long',
        'size_score_short',
      ].sort(),
    )
    for (const key of Object.keys(q))
      expect(key).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
    const choice = q.size_choice
    expect(choice.type === 'choice' && Object.keys(choice.criteria)).toEqual([
      ...SIZES,
    ])
    for (const k of ['size_score_long', 'size_score_short']) {
      const s = q[k]
      expect(s.type === 'score' && s.criteria).toHaveLength(SIZES.length)
    }
  })

  test('sends the PR as XML input to gemini-decision-1', () => {
    const req = buildSizeDecisionRequest(pr)
    expect(req.model).toBe('gemini-decision-1')
    expect(req.input).toContain('<title>Add login</title>')
  })
})

describe('requestSizeDecisions', () => {
  test('returns answers and billed input tokens', async () => {
    const fetchMock = vi.fn(async () =>
      json(200, {
        answers: { is_release: { type: 'noul', noul: 0.1, confidence: 0.9 } },
        usage: { total_input_tokens: 1234 },
      }),
    )
    const res = await requestSizeDecisions('key', pr, fetchMock)
    expect(res.inputTokens).toBe(1234)
    expect(res.answers.is_release.noul).toBe(0.1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toContain('/v1beta/decisions')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'key',
    )
  })

  test('throws with the HTTP status on errors', async () => {
    const err = await requestSizeDecisions(
      'key',
      pr,
      vi.fn(async () => json(429, { error: {} })),
    ).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DecisionsApiError)
    expect((err as DecisionsApiError).status).toBe(429)
  })

  test('treats a blocked prompt as a non-retryable error', async () => {
    const err = await requestSizeDecisions(
      'key',
      pr,
      vi.fn(async () =>
        json(200, { prompt_feedback: { block_reason: 'SAFETY' } }),
      ),
    ).catch((e: unknown) => e)
    expect(classifyDecisionsError(err)).toBe('skip')
  })

  test('wraps network failures as retryable', async () => {
    const err = await requestSizeDecisions(
      'key',
      pr,
      vi.fn(async () => {
        throw new TypeError('fetch failed')
      }),
    ).catch((e: unknown) => e)
    expect(classifyDecisionsError(err)).toBe('retry')
  })
})

describe('classifyDecisionsError', () => {
  test.each([
    [429, 'retry'],
    [503, 'retry'],
    [401, 'abort'],
    [404, 'abort'],
    [400, 'skip'],
  ] as const)('%i → %s', (status, action) => {
    expect(classifyDecisionsError(new DecisionsApiError('x', status))).toBe(
      action,
    )
  })
})
