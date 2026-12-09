/**
 * Decisions API の回答から PR サイズとリスク領域を決める。
 * 分類器の確信度が閾値未満なら null を返し、呼び出し側は generateContent (flash) にフォールバックする。
 */
import { RISK_AREA_VALUES, type RiskArea } from '~/app/libs/pr-size-prompt'
import type { PRInput } from '~/app/services/llm/pr-xml'
import {
  DECISIONS_QUESTIONS_VERSION,
  riskQuestionId,
  SIZES,
  type DecisionAnswers,
  type Size,
} from './decisions'
import { extractFeatures, FEATURE_NAMES } from './features'
import { predictProba, type SoftmaxWeights } from './softmax-regression'
import sizeModelJson from './size-model.json'

export interface SizeModel extends SoftmaxWeights {
  /** 学習時の DECISIONS_QUESTIONS_VERSION。質問を変えたのに学習し直していなければ使わない */
  questionsVersion: string
  version: string
  trainedAt: string
  featureNames: string[]
  classes: string[]
  /** 予測確率の最大値がこれ以上なら Decisions の判定を採用する */
  confidenceThreshold: number
  /** リスク領域ごとの yes 判定の閾値 (noul 確率) */
  riskThresholds: Record<string, number>
  /** 学習時の交差検証の結果など。推論には使わない */
  training?: unknown
}

export function loadSizeModel(json: unknown = sizeModelJson): SizeModel {
  const model = json as SizeModel
  if (model.questionsVersion !== DECISIONS_QUESTIONS_VERSION) {
    throw new Error(
      `size-model.json was trained for questions ${model.questionsVersion}, but the current questions are ${DECISIONS_QUESTIONS_VERSION}. Retrain with lab/classify/decisions.ts train.`,
    )
  }
  if (
    model.featureNames.length !== FEATURE_NAMES.length ||
    model.featureNames.some((n, i) => n !== FEATURE_NAMES[i])
  ) {
    throw new Error('size-model.json feature names do not match FEATURE_NAMES')
  }
  if (model.classes.join() !== SIZES.join()) {
    throw new Error('size-model.json classes do not match SIZES')
  }
  return model
}

export interface SizePrediction {
  size: Size
  confidence: number
  probabilities: number[]
  riskAreas: RiskArea[]
}

export function predictSize(
  model: SizeModel,
  answers: DecisionAnswers,
  pr: Pick<PRInput, 'additions' | 'deletions' | 'changedFiles'>,
): SizePrediction {
  const probabilities = predictProba(model, extractFeatures(answers, pr))
  const confidence = Math.max(...probabilities)
  return {
    size: SIZES[probabilities.indexOf(confidence)],
    confidence,
    probabilities,
    riskAreas: RISK_AREA_VALUES.filter(
      (area) =>
        (answers[riskQuestionId(area)]?.noul ?? 0) >=
        (model.riskThresholds[area] ?? 0.5),
    ),
  }
}

/** 閾値以上なら採用する予測、未満なら null (flash にフォールバック) */
export function acceptedPrediction(
  model: SizeModel,
  prediction: SizePrediction,
): SizePrediction | null {
  return prediction.confidence >= model.confidenceThreshold ? prediction : null
}

export const sizeModelLabel = (model: SizeModel) =>
  `gemini-decision-1+${model.version}`
