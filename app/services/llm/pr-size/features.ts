/**
 * Decisions API の回答と PR の規模から、サイズ分類器の特徴量ベクトルを作る。
 * 並び順は FEATURE_NAMES と一致させる (size-model.json に名前ごと保存して照合する)。
 */
import { RISK_AREA_VALUES } from '~/app/libs/pr-size-prompt'
import type { PRInput } from '~/app/services/llm/pr-xml'
import {
  riskQuestionId,
  SIZES,
  type DecisionAnswer,
  type DecisionAnswers,
} from './decisions'

const SIZE_QUESTIONS = [
  'size_choice',
  'size_score_long',
  'size_score_short',
] as const
const NOUL_QUESTIONS = [
  'is_release',
  'is_mechanical',
  ...RISK_AREA_VALUES.map(riskQuestionId),
]
/** 確率 0 で log が -Infinity にならないための下駄 */
const EPS = 1e-4

export const FEATURE_NAMES: readonly string[] = [
  ...SIZE_QUESTIONS.flatMap((q) => SIZES.map((s) => `${q}:log_p_${s}`)),
  ...NOUL_QUESTIONS.map((q) => `${q}:p_yes`),
  'log1p_changed_lines',
  'log1p_changed_files',
]

/** choice はオプション ID ("XS".."XL")、score は段階の番号 ("0".."4") で確率が返る */
export function sizeProbabilities(
  answer: DecisionAnswer | undefined,
): number[] {
  const probs = answer?.probabilities
  if (!probs) throw new Error('size answer has no probabilities')
  return SIZES.map((s, i) => probs[s] ?? probs[String(i)] ?? 0)
}

export function extractFeatures(
  answers: DecisionAnswers,
  pr: Pick<PRInput, 'additions' | 'deletions' | 'changedFiles'>,
): number[] {
  const features: number[] = []
  for (const q of SIZE_QUESTIONS) {
    for (const p of sizeProbabilities(answers[q])) {
      features.push(Math.log(p + EPS))
    }
  }
  for (const q of NOUL_QUESTIONS) {
    const p = answers[q]?.noul
    if (p === undefined) throw new Error(`missing answer: ${q}`)
    features.push(p)
  }
  features.push(Math.log1p((pr.additions ?? 0) + (pr.deletions ?? 0)))
  features.push(Math.log1p(pr.changedFiles ?? 0))
  return features
}
