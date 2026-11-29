import { ApiError } from '@google/genai'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { classifyGeminiError, createGeminiClient } from './gemini-client'
import { batchClassifyPRs } from './llm-classify'

vi.mock('~/batch/helper/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const errorBody = (code: number) => ({
  error: { code, message: `error ${code}`, status: 'ERR' },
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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createGeminiClient', () => {
  test('calls the v1beta endpoint, where preview models exist', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, {
        candidates: [{ content: { parts: [{ text: 'ok' }], role: 'model' } }],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const ai = createGeminiClient('test-key')
    await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: 'hi',
    })

    const url = String((fetchMock.mock.calls[0] as unknown[])[0])
    expect(url).toContain('/v1beta/models/gemini-3-flash-preview:')
  })
})

describe('classifyGeminiError', () => {
  const apiError = (status: number) =>
    new ApiError({ message: `error ${status}`, status })

  test.each([429, 500, 503])('retries %i', (status) => {
    expect(classifyGeminiError(apiError(status))).toBe('retry')
  })

  test.each([401, 403, 404])('aborts on %i', (status) => {
    expect(classifyGeminiError(apiError(status))).toBe('abort')
  })

  test('skips other client errors', () => {
    expect(classifyGeminiError(apiError(400))).toBe('skip')
  })

  test('retries non-API errors such as network failures', () => {
    expect(classifyGeminiError(new TypeError('fetch failed'))).toBe('retry')
  })
})

describe('batchClassifyPRs error handling', () => {
  test('aborts the whole batch without retrying when the model is not found', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(404, errorBody(404)))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      batchClassifyPRs([pr(1), pr(2), pr(3)], {
        apiKey: 'test-key',
        concurrency: 1,
        delayMs: 0,
      }),
    ).rejects.toThrow(/aborting classification/)
    // 最初の PR で 1 回だけ呼んで止まる (再試行も、残りの PR もしない)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('skips a PR the API rejects as a bad request and moves on', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(400, errorBody(400)))
    vi.stubGlobal('fetch', fetchMock)

    const result = await batchClassifyPRs([pr(1), pr(2)], {
      apiKey: 'test-key',
      concurrency: 1,
      delayMs: 0,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.errorCount).toBe(2)
    expect(result.successCount).toBe(0)
  })
})
