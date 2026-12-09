import { m } from '~/app/paraglide/messages'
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

/** 画面に出す名前。言語で変わるので、呼んだ時点の言語で文字列を作る */
export const PR_TYPE_LABELS: Record<PrType, () => string> = {
  normal: m.pr_type_normal,
  release: m.pr_type_release,
  'template-merge': m.pr_type_template_merge,
  dependency: m.pr_type_dependency,
}
