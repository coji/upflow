export const PR_TYPES = [
  'normal',
  'release',
  'template-merge',
  'dependency',
] as const

export type PrType = (typeof PR_TYPES)[number]

export const OPTIONAL_PR_TYPES = [
  'release',
  'template-merge',
  'dependency',
] as const satisfies readonly PrType[]

export type OptionalPrType = (typeof OPTIONAL_PR_TYPES)[number]

export type PrTypeWarning = 'signal-conflict'

export const PR_TYPE_LABELS: Record<PrType, string> = {
  normal: 'Normal',
  release: 'Release',
  'template-merge': 'Template merge',
  dependency: 'Dependency',
}
