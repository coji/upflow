import { RISK_AREA_VALUES } from '~/app/libs/pr-size-prompt'
import { riskQuestionId, SIZES, type DecisionAnswers } from './decisions'

/** テスト用: すべての質問に答えた Decisions API の回答 */
export function makeAnswers(
  overrides: Partial<{
    sizeProbs: number[]
    release: number
    mechanical: number
    risk: Partial<Record<string, number>>
  }> = {},
): DecisionAnswers {
  const probs = overrides.sizeProbs ?? [0.1, 0.2, 0.4, 0.2, 0.1]
  const answers: DecisionAnswers = {
    size_choice: {
      type: 'choice',
      confidence: Math.max(...probs),
      choice: SIZES[probs.indexOf(Math.max(...probs))],
      probabilities: Object.fromEntries(SIZES.map((s, i) => [s, probs[i]])),
    },
    size_score_long: {
      type: 'score',
      confidence: Math.max(...probs),
      probabilities: Object.fromEntries(probs.map((p, i) => [String(i), p])),
    },
    size_score_short: {
      type: 'score',
      confidence: Math.max(...probs),
      probabilities: Object.fromEntries(probs.map((p, i) => [String(i), p])),
    },
    is_release: {
      type: 'noul',
      confidence: 0.9,
      noul: overrides.release ?? 0.1,
    },
    is_mechanical: {
      type: 'noul',
      confidence: 0.9,
      noul: overrides.mechanical ?? 0.1,
    },
  }
  for (const area of RISK_AREA_VALUES) {
    answers[riskQuestionId(area)] = {
      type: 'noul',
      confidence: 0.9,
      noul: overrides.risk?.[area] ?? 0.05,
    }
  }
  return answers
}
