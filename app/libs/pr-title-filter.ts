import { z } from 'zod'
import { m } from '~/app/paraglide/messages'

export const PR_FILTER_TARGETS = ['title', 'branch'] as const
export type PrFilterTarget = (typeof PR_FILTER_TARGETS)[number]

/** 画面に出す名前。言語で変わるので、呼んだ時点の言語で文字列を作る */
export const PR_FILTER_TARGET_LABELS: Record<PrFilterTarget, () => string> = {
  title: m.pr_filter_target_title,
  branch: m.common_branch,
}

export interface PrFilterPattern {
  target: PrFilterTarget
  pattern: string
}

export const PR_TITLE_FILTER_PATTERN_MIN_LENGTH = 2
export const PR_TITLE_FILTER_PATTERN_MAX_LENGTH = 200

export const prTitleFilterPatternSchema = z
  .string()
  .trim()
  .min(
    PR_TITLE_FILTER_PATTERN_MIN_LENGTH,
    `pattern must be at least ${PR_TITLE_FILTER_PATTERN_MIN_LENGTH} characters`,
  )
  .max(
    PR_TITLE_FILTER_PATTERN_MAX_LENGTH,
    `pattern must be at most ${PR_TITLE_FILTER_PATTERN_MAX_LENGTH} characters`,
  )

export const normalizePattern = (input: string): string =>
  input.trim().normalize('NFC').toLowerCase()

export const matchesPattern = (
  title: string,
  normalizedPattern: string,
): boolean => title.toLowerCase().includes(normalizedPattern)

export const translatePrTitleFilterError = (message: string): string => {
  if (/UNIQUE\s+constraint\s+failed/i.test(message)) {
    return m.pr_filters_duplicate()
  }
  return message
}

export interface PatternCandidate {
  value: string
  label: string
  kind: 'bracket' | 'bracket-prefix' | 'colon-prefix'
}

const BRACKET_RE = /\[([^\]]+)\]/g
const BRACKET_PREFIX_RE = /^\[(\p{L}+)[-_]/u
const COLON_PREFIX_RE = /^(\p{L}+):/u

export const extractPatternCandidates = (title: string): PatternCandidate[] => {
  const candidates: PatternCandidate[] = []
  const seen = new Set<string>()

  const push = (value: string, kind: PatternCandidate['kind']) => {
    const normalized = normalizePattern(value)
    if (normalized.length < PR_TITLE_FILTER_PATTERN_MIN_LENGTH) return
    if (seen.has(normalized)) return
    seen.add(normalized)
    candidates.push({ value, label: value, kind })
  }

  for (const match of title.matchAll(BRACKET_RE)) {
    push(`[${match[1]}]`, 'bracket')

    const prefixMatch = match[0].match(BRACKET_PREFIX_RE)
    if (prefixMatch) {
      push(`[${prefixMatch[1]}-`, 'bracket-prefix')
    }
  }

  const colonMatch = title.match(COLON_PREFIX_RE)
  if (colonMatch) {
    push(`${colonMatch[1]}:`, 'colon-prefix')
  }

  return candidates
}
