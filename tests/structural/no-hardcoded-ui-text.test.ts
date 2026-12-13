import { globSync } from 'node:fs'
import path from 'node:path'
import { Project, type SourceFile, SyntaxKind } from 'ts-morph'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

const SCAN_GLOBS = ['app/**/*.tsx']
const IGNORE_GLOBS = [
  '**/*.test.tsx',
  '**/*.spec.tsx',
  'app/paraglide/**',
  '**/node_modules/**',
]

const TEXT_ATTRIBUTES = new Set([
  'placeholder',
  'title',
  'aria-label',
  'alt',
  'label',
  'desc',
  'description',
  'confirmText',
])

const ALLOWED = new Set([
  'Upflow',
  'GitHub',
  'GitHub App',
  'English',
  'Workload',
  'Review Stacks',
  'Throughput',
  'Ongoing',
  'Merged',
  'Deployed',
  'Analysis',
  'Cycle Time',
  'Review Bottleneck',
  'Inventory',
  'Feedbacks',
  'DB:',
  'GitHub:',
  'Commits',
  'Reviews',
  'Discussions',
  'Timeline Items',
  'Pull Request Reviews',
  'Pull Request Reviewers',
  'pullRequestReviews (JSON)',
  'pullRequestReviewers (JSON)',
  'my-team',
  'URL: /',
])

interface Violation {
  file: string
  line: number
  text: string
}

const hasWord = (text: string) => /[A-Za-z]{2,}/.test(text)

export function findHardcodedText(sf: SourceFile, file: string): Violation[] {
  const violations: Violation[] = []
  const push = (line: number, raw: string) => {
    const text = raw.replace(/\s+/g, ' ').trim()
    if (!hasWord(text) || ALLOWED.has(text)) return
    violations.push({ file, line, text })
  }

  sf.forEachDescendant((node) => {
    if (node.getKind() === SyntaxKind.JsxText) {
      push(node.getStartLineNumber(), node.getText())
      return
    }
    if (node.getKind() !== SyntaxKind.JsxAttribute) return
    const attr = node.asKindOrThrow(SyntaxKind.JsxAttribute)
    if (!TEXT_ATTRIBUTES.has(attr.getNameNode().getText())) return
    const init = attr.getInitializer()
    if (!init) return
    if (init.getKind() === SyntaxKind.StringLiteral) {
      push(
        attr.getStartLineNumber(),
        init.asKindOrThrow(SyntaxKind.StringLiteral).getLiteralText(),
      )
      return
    }
    const expr = init
      .asKind(SyntaxKind.JsxExpression)
      ?.getExpression()
      ?.asKind(SyntaxKind.NoSubstitutionTemplateLiteral)
    if (expr) push(attr.getStartLineNumber(), expr.getLiteralText())
  })
  return violations
}

const project = new Project({
  skipAddingFilesFromTsConfig: true,
  skipFileDependencyResolution: true,
})

describe('No hardcoded UI text in JSX — use m.<key>()', () => {
  const files = globSync(SCAN_GLOBS, { cwd: ROOT, exclude: IGNORE_GLOBS })

  it(`scans at least one file (matched ${files.length})`, () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it('has no English text written directly in JSX', { timeout: 60_000 }, () => {
    const violations = files.flatMap((rel) =>
      findHardcodedText(
        project.addSourceFileAtPath(path.resolve(ROOT, rel)),
        rel,
      ),
    )
    expect(violations).toEqual([])
  })

  it('catches synthetic violations (sanity check on the matcher)', () => {
    const sf = new Project({
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: true,
    }).createSourceFile(
      'synthetic.tsx',
      `
        export const A = () => (
          <div className="flex" title="Delete team">
            Save changes
            <input name="intent" placeholder={\`Search repositories\`} />
            <span>{m.ok()}</span>
            <b>GitHub</b>
            <i>42 / 7</i>
          </div>
        )
      `,
    )
    expect(findHardcodedText(sf, 'synthetic.tsx').map((v) => v.text)).toEqual([
      'Delete team',
      'Save changes',
      'Search repositories',
    ])
  })
})
