import { PR_SIZE_LABELS, type PRSize } from './pr-classify'

export const SIZE_LEVELS: Record<
  PRSize,
  { summary: string; examples: string }
> = {
  XS: {
    summary:
      'Near-zero cognitive load. Mechanical, localized. No need to understand intent.',
    examples:
      'typo fixes, config value changes, lock file updates, version bumps, dependency updates, bot-generated releases, pure file moves/renames, removing unused code in bulk, revert PRs, release/merge PRs (pre-reviewed code being merged between branches).',
  },
  S: {
    summary: 'Low cognitive load. Single concern, straightforward to verify.',
    examples:
      'small bug fixes, adding a test for existing behavior, doc/README updates, feature flag toggles, minor dependency updates requiring small code adjustments.',
  },
  M: {
    summary:
      "Moderate cognitive load. One component's context needed. Change boundaries are clear.",
    examples:
      'scoped new feature (1 endpoint, 1 component), module-internal refactor, multi-file changes with a single purpose.',
  },
  L: {
    summary:
      'High cognitive load. Multiple components OR risky area (DB schema, auth, payment, security).',
    examples:
      'cross-cutting changes (DB + API + UI), auth/payment/security logic, new subsystem, changes requiring understanding of dependencies between multiple modules.',
  },
  XL: {
    summary: 'Very high cognitive load. System-level understanding required.',
    examples: 'architecture overhauls, framework migrations, major rewrites.',
  },
}

export const SIZE_DEFINITIONS = [
  'Classification is based on reviewer cognitive load and impact scope — NOT diff line count.',
  ...PR_SIZE_LABELS.map((size) => {
    const { summary, examples } = SIZE_LEVELS[size]
    return `${size} — ${summary}\n  Examples: ${examples}`
  }),
].join('\n\n')

export const DECISION_PROCEDURE = `Step 1: Is the change MECHANICAL? (version bump, rename, revert, release, merge between branches, lock file updates, codegen)
  → Yes: classify as XS (no intent to read) or S (minimal intent to verify).

Step 2: Does the change touch a RISKY AREA? (DB schema/migration, auth, payment/billing, security, external API integration)
  → Yes: classify as at least L, regardless of diff size. Even 10 lines of auth logic require high cognitive load.

Step 3: How many COMPONENTS does the change span?
  → Single concern within one module → S
  → One component with clear boundaries → M
  → Multiple components or cross-cutting (e.g. DB + API + UI) → L
  → System-wide, architecture-level → XL

Step 4: Use diff volume only as a TIEBREAKER when cognitive load is ambiguous between adjacent levels.

Step 5: Verify — would the adjacent level (one above or below) be more accurate? Prefer the level that better reflects the reviewer's actual cognitive effort.`

export const RISK_AREA_VALUES = [
  'auth',
  'DB schema/migration',
  'payment/billing',
  'security',
  'external API',
] as const

export type RiskArea = (typeof RISK_AREA_VALUES)[number]

export const SUPPORTED_LANGUAGES = ['en', 'ja'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]

const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  ja: 'Japanese',
}

export function buildOutputLanguageSection(
  language?: string,
  subject = 'the output',
): string {
  if (!language || language === 'en') return ''
  const name = LANGUAGE_NAMES[language as Language] ?? 'English'
  return `\n\n<output_language>\nWrite ${subject} in ${name}.\n</output_language>`
}
