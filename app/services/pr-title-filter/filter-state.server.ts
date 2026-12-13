import type {
  HiddenPrBreakdownInput,
  HiddenPrBreakdownRow,
} from '~/app/services/pr-query/conditions.server'
import { listEnabledPrTitleFilterPatterns } from '~/app/services/pr-title-filter/queries.server'
import type { OrganizationId } from '~/app/types/organization'
import {
  HIDDEN_PR_REASONS,
  type HiddenPrReason,
  type HiddenPrSummary,
} from '~/app/libs/hidden-prs'
import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import type { PrType } from '~/app/libs/pr-type'
import {
  parseIncludedPrTypes,
  toAllowedPrTypes,
} from '~/app/libs/pr-type-filter'

export interface PrFilterLoaderState {
  showFiltered: boolean
  normalizedPatterns: readonly PrFilterPattern[]
  enabledPatterns: readonly PrFilterPattern[]
  filterActive: boolean
  prTypes: readonly PrType[]
}

export const loadPrFilterState = async (
  url: URL,
  organizationId: OrganizationId,
): Promise<PrFilterLoaderState> => {
  const showFiltered = url.searchParams.get('showFiltered') === '1'
  const prTypes = toAllowedPrTypes(parseIncludedPrTypes(url.searchParams))
  const enabled = await listEnabledPrTitleFilterPatterns(organizationId)
  return {
    showFiltered,
    normalizedPatterns: showFiltered ? [] : enabled,
    enabledPatterns: enabled,
    filterActive: !showFiltered && enabled.length > 0,
    prTypes,
  }
}

export const filterCacheKeySuffix = (state: PrFilterLoaderState): string => {
  const sf = state.showFiltered ? 't' : 'f'
  const patternSignature = JSON.stringify(
    state.normalizedPatterns.map((p) => `${p.target}:${p.pattern}`).sort(),
  )
  const prTypes = [...state.prTypes].sort().join(',')
  return `sf=${sf}:patterns=${patternSignature}:types=${prTypes}`
}

export interface HiddenPrSummaryOptions {
  typesApplicable?: boolean
  hideDrafts?: boolean
}

export const toHiddenPrBreakdownInput = (
  state: PrFilterLoaderState,
  options: HiddenPrSummaryOptions = {},
): HiddenPrBreakdownInput => ({
  prTypes: state.prTypes,
  typesApplicable: options.typesApplicable ?? true,
  enabledPatterns: state.enabledPatterns,
  filterActive: state.filterActive,
  hideDrafts: options.hideDrafts,
})

const ROW_KEYS: Record<HiddenPrReason, keyof HiddenPrBreakdownRow> = {
  release: 'hiddenRelease',
  'template-merge': 'hiddenTemplateMerge',
  dependency: 'hiddenDependency',
  draft: 'hiddenDraft',
  filter: 'hiddenFilter',
}

const isApplicable = (
  reason: HiddenPrReason,
  input: HiddenPrBreakdownInput,
): boolean => {
  if (reason === 'draft') return input.hideDrafts !== undefined
  if (reason === 'filter') return input.enabledPatterns.length > 0
  return input.typesApplicable
}

const isActive = (
  reason: HiddenPrReason,
  input: HiddenPrBreakdownInput,
): boolean => {
  if (reason === 'draft') return input.hideDrafts === true
  if (reason === 'filter') return input.filterActive
  return !input.prTypes.includes(reason)
}

export const toHiddenPrSummary = (
  row: HiddenPrBreakdownRow,
  input: HiddenPrBreakdownInput,
): HiddenPrSummary => {
  const reasons = HIDDEN_PR_REASONS.filter((r) => isApplicable(r, input)).map(
    (reason) => ({
      reason,
      active: isActive(reason, input),
      count: Number(row[ROW_KEYS[reason]]),
    }),
  )
  return {
    reasons,
    hiddenCount: reasons
      .filter((r) => r.active)
      .reduce((sum, r) => sum + r.count, 0),
  }
}

/**
 * 非表示メニュー用の件数を数える。`counter` は `hiddenPrBreakdown(input)` を
 * select に並べ、画面の母集団 (種別・Draft・パターンでは絞らない) を 1 回 scan すること。
 */
export const loadHiddenPrSummary = async (
  state: PrFilterLoaderState,
  counter: (input: HiddenPrBreakdownInput) => Promise<HiddenPrBreakdownRow>,
  options: HiddenPrSummaryOptions = {},
): Promise<HiddenPrSummary> => {
  const input = toHiddenPrBreakdownInput(state, options)
  return toHiddenPrSummary(await counter(input), input)
}
