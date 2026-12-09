import type { OptionalPrType } from './pr-type'
import { m } from '~/app/paraglide/messages'

export const HIDDEN_PR_REASONS = [
  'release',
  'template-merge',
  'dependency',
  'draft',
  'filter',
] as const satisfies readonly (OptionalPrType | 'draft' | 'filter')[]

export type HiddenPrReason = (typeof HIDDEN_PR_REASONS)[number]

export const HIDDEN_PR_REASON_LABELS: Record<HiddenPrReason, () => string> = {
  release: m.hidden_reason_release,
  'template-merge': m.hidden_reason_template_merge,
  dependency: m.hidden_reason_dependency,
  draft: m.hidden_reason_draft,
  filter: m.hidden_reason_filter,
}

export interface HiddenPrReasonCount {
  reason: HiddenPrReason
  active: boolean
  /**
   * この理由に該当し、並びで手前にある有効な理由には該当しない PR の数。
   * active な行の合計が実際に隠れている件数になる。active でない行は、後ろの有効な
   * 理由で既に隠れている PR も含むので、チェックしても合計がその分増えるとは限らない。
   */
  count: number
}

export interface HiddenPrSummary {
  reasons: HiddenPrReasonCount[]
  hiddenCount: number
}
