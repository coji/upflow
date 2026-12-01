import { ApiError, GoogleGenAI } from '@google/genai'

/**
 * `@google/genai` 3.x から既定の API version が `v1` になった。`v1` には preview
 * モデル (`gemini-3-flash-preview` など) が無く、generateContent が 404 になる。
 * 2.x と同じ `v1beta` を明示して、preview モデルを使い続けられるようにする。
 */
export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } })
}

export type GeminiErrorAction = 'retry' | 'skip' | 'abort'

export function classifyGeminiError(err: unknown): GeminiErrorAction {
  if (!(err instanceof ApiError)) return 'retry'
  const { status } = err
  if (status === 429 || status >= 500) return 'retry'
  if (status === 401 || status === 403 || status === 404) return 'abort'
  return 'skip'
}
