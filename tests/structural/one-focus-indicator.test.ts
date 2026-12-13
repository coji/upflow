// Rule: every focusable element shows the same focus indicator, the
// `:focus-visible` outline in app/styles/globals.css (2px ink, 2px offset).
// A component must not draw its own ring or hide the outline on focus, which
// is how shadcn components ship (`focus-visible:ring-ring/50` reached ~1.1:1).
// See DESIGN.md (Components > Focus).
import { globSync } from 'node:fs'
import path from 'node:path'
import { Project, type SourceFile, SyntaxKind } from 'ts-morph'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

const FORBIDDEN =
  /^(?:[^\s:]+:)*(?:ring-ring(?:\/\d+)?|ring-sidebar-ring|ring-offset-background)$|^(?:[^\s:]+:)*(?:focus-visible|focus|has-focus):(?:ring-\S+|outline-none|outline-hidden|border-ring)$/

interface Violation {
  file: string
  line: number
  token: string
}

export function findFocusRingTokens(sf: SourceFile, file: string) {
  const violations: Violation[] = []
  sf.forEachDescendant((node) => {
    const kind = node.getKind()
    if (
      kind !== SyntaxKind.StringLiteral &&
      kind !== SyntaxKind.NoSubstitutionTemplateLiteral &&
      kind !== SyntaxKind.TemplateHead &&
      kind !== SyntaxKind.TemplateMiddle &&
      kind !== SyntaxKind.TemplateTail
    )
      return
    for (const token of node.getText().slice(1, -1).split(/\s+/)) {
      if (FORBIDDEN.test(token))
        violations.push({ file, line: node.getStartLineNumber(), token })
    }
  })
  return violations
}

const project = new Project({
  skipAddingFilesFromTsConfig: true,
  skipFileDependencyResolution: true,
})

describe('One focus indicator: no per-component focus rings', () => {
  it('app/**/*.tsx draws no ring and hides no outline on focus', () => {
    const files = globSync('app/**/*.tsx', {
      cwd: ROOT,
      exclude: ['app/paraglide/**', '**/*.test.tsx'],
    })
    expect(files.length).toBeGreaterThan(0)
    const violations = files.flatMap((rel) =>
      findFocusRingTokens(
        project.addSourceFileAtPath(path.resolve(ROOT, rel)),
        rel,
      ),
    )
    expect(violations).toEqual([])
  })

  it('catches a synthetic violation (sanity check on the matcher)', () => {
    const sf = project.createSourceFile(
      'synthetic-focus.tsx',
      `const a = 'outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50'
       const b = \`px-2 \${x} focus-visible:outline-none\`
       const c = 'outline-hidden data-highlighted:bg-accent'`,
    )
    expect(
      findFocusRingTokens(sf, 'synthetic-focus.tsx').map((v) => v.token),
    ).toEqual([
      'focus-visible:ring-3',
      'focus-visible:ring-ring/50',
      'focus-visible:outline-none',
    ])
  })
})
