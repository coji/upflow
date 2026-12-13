import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DECISIONS_QUESTIONS_VERSION, SIZES } from './pr-size/decisions'
import { FEATURE_NAMES } from './pr-size/features'
import type { SizeModel } from './pr-size/size-model'
import { makeAnswers } from './pr-size/test-answers'
import { batchClassifyPRs } from './llm-classify'

vi.mock('~/app/libs/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const noBias = () => SIZES.map(() => 0)
const confidentIn = (size: (typeof SIZES)[number]) =>
  SIZES.map((s) => (s === size ? 8 : 0))

let modelBias = noBias()
vi.mock('~/app/services/llm/pr-size/size-model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./pr-size/size-model')>()
  return {
    ...actual,
    loadSizeModel: (): SizeModel => ({
      version: 'test-model',
      questionsVersion: DECISIONS_QUESTIONS_VERSION,
      trainedAt: '',
      featureNames: [...FEATURE_NAMES],
      classes: [...SIZES],
      confidenceThreshold: 0.6,
      riskThresholds: {},
      weights: SIZES.map(() => FEATURE_NAMES.map(() => 0)),
      bias: modelBias,
    }),
  }
})

const pr = (number: number) => ({
  number,
  repositoryId: 'repo-1',
  title: `PR ${number}`,
  author: 'alice',
  body: null,
  sourceBranch: 'feature',
  targetBranch: 'main',
  additions: 1,
  deletions: 1,
  changedFiles: 1,
  files: [],
})

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const flashResponse = () =>
  json(200, {
    candidates: [
      {
        content: {
          role: 'model',
          parts: [
            {
              text: JSON.stringify({
                complexity: 'S',
                reason: 'small fix',
                risk_areas: [],
              }),
            },
          ],
        },
      },
    ],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10 },
  })

function stubApis(decisions: () => Response) {
  const calls = { decisions: 0, flash: 0 }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      if (String(input).includes('/v1beta/decisions')) {
        calls.decisions++
        return decisions()
      }
      calls.flash++
      return flashResponse()
    }),
  )
  return calls
}

const decisionsOk = () =>
  json(200, {
    answers: makeAnswers({ risk: { auth: 0.9 } }),
    usage: { total_input_tokens: 3000 },
  })

const options = {
  apiKey: 'test-key',
  concurrency: 1,
  delayMs: 0,
  strategy: 'hybrid' as const,
}

beforeEach(() => {
  modelBias = noBias()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('batchClassifyPRs hybrid strategy', () => {
  test('uses the Decisions answer when the model is confident, without generateContent', async () => {
    modelBias = confidentIn('L')
    const calls = stubApis(decisionsOk)

    const result = await batchClassifyPRs([pr(1), pr(2)], options)

    expect(calls).toEqual({ decisions: 2, flash: 0 })
    expect(result.decisionsCount).toBe(2)
    expect(result.results.get('repo-1#1')).toEqual({
      complexity: 'L',
      reason: null,
      risk_areas: ['auth'],
      classifierModel: 'gemini-decision-1+test-model',
    })
    expect(result.estimatedCost).toBeCloseTo((6000 / 1e6) * 0.1)
  })

  test('falls back to generateContent when the model is unsure', async () => {
    const calls = stubApis(decisionsOk)

    const result = await batchClassifyPRs([pr(1)], options)

    expect(calls).toEqual({ decisions: 1, flash: 1 })
    expect(result.decisionsCount).toBe(0)
    expect(result.results.get('repo-1#1')).toMatchObject({
      complexity: 'S',
      reason: 'small fix',
      classifierModel: 'gemini-3-flash-preview',
    })
  })

  test('stops calling Decisions after it is not found and classifies the rest with generateContent', async () => {
    modelBias = confidentIn('L')
    const calls = stubApis(() => json(404, { error: { code: 404 } }))

    const result = await batchClassifyPRs([pr(1), pr(2), pr(3)], options)

    expect(calls).toEqual({ decisions: 1, flash: 3 })
    expect(result.successCount).toBe(3)
    expect(result.errorCount).toBe(0)
  })

  test('falls back for one PR the Decisions API rejects as a bad request', async () => {
    modelBias = confidentIn('L')
    let n = 0
    const calls = stubApis(() =>
      n++ === 0 ? json(400, { error: { code: 400 } }) : decisionsOk(),
    )

    const result = await batchClassifyPRs([pr(1), pr(2)], options)

    expect(calls).toEqual({ decisions: 2, flash: 1 })
    expect(result.decisionsCount).toBe(1)
  })

  test('the flash strategy never calls Decisions', async () => {
    const calls = stubApis(decisionsOk)
    await batchClassifyPRs([pr(1)], { ...options, strategy: 'flash' })
    expect(calls).toEqual({ decisions: 0, flash: 1 })
  })
})
