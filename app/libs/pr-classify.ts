import { m } from '~/app/paraglide/messages'
export type PRSize = 'XS' | 'S' | 'M' | 'L' | 'XL'

export type PRSizeLabel = PRSize | 'Unclassified'

export const PR_SIZE_LABELS = ['XS', 'S', 'M', 'L', 'XL'] as const

export const PR_SIZE_RANK: Record<string, number> = {
  XS: 0,
  S: 1,
  M: 2,
  L: 3,
  XL: 4,
}

/** The name shown on screen: XS-XL as they are, "Unclassified" translated. */
export function prSizeDisplayLabel(label: PRSizeLabel): string {
  return label === 'Unclassified' ? m.pr_size_unclassified() : label
}

export const PR_SIZE_STYLE: Record<PRSizeLabel, string> = {
  XS: 'bg-slate-400 text-neutral-950',
  S: 'bg-emerald-500 text-neutral-950',
  M: 'bg-blue-500 text-neutral-950',
  L: 'bg-amber-500 text-neutral-950',
  XL: 'bg-red-500 text-neutral-950',
  Unclassified: '',
}

export const PR_SIZE_COLORS: Record<PRSizeLabel, string> = {
  XS: 'oklch(0.65 0.01 264)',
  S: 'oklch(0.65 0.2 160)',
  M: 'oklch(0.55 0.2 260)',
  L: 'oklch(0.75 0.18 80)',
  XL: 'var(--color-destructive)',
  Unclassified: 'var(--color-muted-foreground)',
}

export const PR_SIZE_DESCRIPTION: Record<PRSize, () => string> = {
  XS: m.pr_size_description_xs,
  S: m.pr_size_description_s,
  M: m.pr_size_description_m,
  L: m.pr_size_description_l,
  XL: m.pr_size_description_xl,
}

export function getPRComplexity(pr: {
  complexity: string | null
  correctedComplexity?: string | null
}): PRSizeLabel {
  const value = pr.correctedComplexity ?? pr.complexity
  if (value != null && (PR_SIZE_LABELS as readonly string[]).includes(value)) {
    return value as PRSizeLabel
  }
  return 'Unclassified'
}

export function parseRiskAreas(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String)
  if (typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed.map(String)
  } catch {}
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function complexitySortingFn<
  T extends { correctedComplexity: string | null; complexity: string | null },
>(a: { original: T }, b: { original: T }): number {
  const aVal = a.original.correctedComplexity ?? a.original.complexity ?? ''
  const bVal = b.original.correctedComplexity ?? b.original.complexity ?? ''
  return (PR_SIZE_RANK[aVal] ?? 5) - (PR_SIZE_RANK[bVal] ?? 5)
}
