import { describe, expect, test } from 'vitest'
import { extractFeatures, FEATURE_NAMES, sizeProbabilities } from './features'
import { makeAnswers } from './test-answers'

const pr = { additions: 9, deletions: 0, changedFiles: 0 }

describe('extractFeatures', () => {
  test('returns one value per feature name', () => {
    expect(extractFeatures(makeAnswers(), pr)).toHaveLength(
      FEATURE_NAMES.length,
    )
  })

  test('puts log probabilities, yes probabilities and size in the named order', () => {
    const f = extractFeatures(
      makeAnswers({ release: 0.8, risk: { auth: 0.7 } }),
      pr,
    )
    const at = (name: string) => f[FEATURE_NAMES.indexOf(name)]
    expect(at('size_choice:log_p_M')).toBeCloseTo(Math.log(0.4 + 1e-4))
    expect(at('size_score_short:log_p_XS')).toBeCloseTo(Math.log(0.1 + 1e-4))
    expect(at('is_release:p_yes')).toBe(0.8)
    expect(at('risk_auth:p_yes')).toBe(0.7)
    expect(at('log1p_changed_lines')).toBeCloseTo(Math.log(10))
    expect(at('log1p_changed_files')).toBe(0)
  })

  test('stays finite when a probability is 0', () => {
    const f = extractFeatures(makeAnswers({ sizeProbs: [1, 0, 0, 0, 0] }), pr)
    expect(f.every(Number.isFinite)).toBe(true)
  })

  test('throws when a question is missing from the answers', () => {
    const answers = makeAnswers()
    delete answers.is_mechanical
    expect(() => extractFeatures(answers, pr)).toThrow(/is_mechanical/)
  })
})

describe('sizeProbabilities', () => {
  test('reads choice answers by size and score answers by level index', () => {
    const a = makeAnswers({ sizeProbs: [0.5, 0.2, 0.1, 0.1, 0.1] })
    expect(sizeProbabilities(a.size_choice)).toEqual([0.5, 0.2, 0.1, 0.1, 0.1])
    expect(sizeProbabilities(a.size_score_long)).toEqual([
      0.5, 0.2, 0.1, 0.1, 0.1,
    ])
  })
})
