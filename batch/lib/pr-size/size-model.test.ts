import { describe, expect, test } from 'vitest'
import { DECISIONS_QUESTIONS_VERSION, SIZES } from './decisions'
import { FEATURE_NAMES } from './features'
import {
  acceptedPrediction,
  loadSizeModel,
  predictSize,
  type SizeModel,
} from './size-model'
import { makeAnswers } from './test-answers'

const pr = { additions: 10, deletions: 2, changedFiles: 3 }

/** 特徴量を無視して bias だけでクラスを決めるモデル */
function biasModel(bias: number[]): SizeModel {
  return {
    version: 'test',
    questionsVersion: DECISIONS_QUESTIONS_VERSION,
    trainedAt: '',
    featureNames: [...FEATURE_NAMES],
    classes: [...SIZES],
    confidenceThreshold: 0.6,
    riskThresholds: { auth: 0.4, security: 0.9 },
    weights: SIZES.map(() => FEATURE_NAMES.map(() => 0)),
    bias,
  }
}

describe('loadSizeModel', () => {
  test('accepts the committed model', () => {
    const model = loadSizeModel()
    expect(model.weights).toHaveLength(SIZES.length)
    expect(model.weights[0]).toHaveLength(FEATURE_NAMES.length)
    expect(model.confidenceThreshold).toBeGreaterThan(0)
  })

  test('refuses a model trained for other questions', () => {
    expect(() =>
      loadSizeModel({ ...biasModel([0, 0, 0, 0, 0]), questionsVersion: 'old' }),
    ).toThrow(/Retrain/)
  })

  test('refuses a model whose features do not match', () => {
    expect(() =>
      loadSizeModel({
        ...biasModel([0, 0, 0, 0, 0]),
        featureNames: FEATURE_NAMES.slice(1),
      }),
    ).toThrow(/feature names/)
  })

  test('committed model predicts every PR without throwing', () => {
    const p = predictSize(loadSizeModel(), makeAnswers(), pr)
    expect(SIZES).toContain(p.size)
    expect(p.probabilities.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
  })
})

describe('predictSize', () => {
  test('picks the most probable class and reports its probability', () => {
    const p = predictSize(biasModel([0, 0, 0, 5, 0]), makeAnswers(), pr)
    expect(p.size).toBe('L')
    expect(p.confidence).toBeGreaterThan(0.9)
  })

  test('applies per-area risk thresholds, defaulting to 0.5', () => {
    const p = predictSize(
      biasModel([0, 0, 0, 0, 0]),
      makeAnswers({
        risk: {
          auth: 0.45,
          security: 0.8,
          'DB schema/migration': 0.55,
          'external API': 0.45,
        },
      }),
      pr,
    )
    expect(p.riskAreas).toEqual(['auth', 'DB schema/migration'])
  })
})

describe('acceptedPrediction', () => {
  test('keeps confident predictions and drops the rest', () => {
    const confident = predictSize(biasModel([0, 0, 0, 5, 0]), makeAnswers(), pr)
    const unsure = predictSize(biasModel([0, 0, 0, 0, 0]), makeAnswers(), pr)
    const model = biasModel([0, 0, 0, 0, 0])
    expect(acceptedPrediction(model, confident)).toBe(confident)
    expect(acceptedPrediction(model, unsure)).toBeNull()
  })
})
