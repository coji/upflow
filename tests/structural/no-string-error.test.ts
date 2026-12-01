import { globSync } from 'node:fs'
import path from 'node:path'
import { Project, SyntaxKind } from 'ts-morph'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

const ERROR_VAR_NAMES = new Set(['e', 'err', 'error', 'exception', 'exc'])

const SCAN_GLOBS = ['app/**/*.{ts,tsx}', 'batch/**/*.ts']
const IGNORE_GLOBS = [
  '**/*.test.{ts,tsx}',
  '**/*.spec.{ts,tsx}',
  '**/__tests__/**',
  '**/node_modules/**',
]

interface Violation {
  file: string
  line: number
  text: string
}

const sharedProject = new Project({
  skipAddingFilesFromTsConfig: true,
  skipFileDependencyResolution: true,
})

function findStringErrorViolations(absFilePath: string): Violation[] {
  const sf = sharedProject.addSourceFileAtPath(absFilePath)
  const violations: Violation[] = []
  const relPath = path.relative(ROOT, absFilePath)

  sf.forEachDescendant((node) => {
    if (node.getKind() !== SyntaxKind.CallExpression) return
    const call = node.asKindOrThrow(SyntaxKind.CallExpression)
    if (call.getExpression().getText() !== 'String') return

    const [arg] = call.getArguments()
    if (!arg || arg.getKind() !== SyntaxKind.Identifier) return
    const name = arg.getText()
    if (!ERROR_VAR_NAMES.has(name)) return

    violations.push({
      file: relPath,
      line: call.getStartLineNumber(),
      text: call.getText(),
    })
  })

  return violations
}

describe('No String(error) — use getErrorMessage[ForLog]', () => {
  const matchedFiles = globSync(SCAN_GLOBS, {
    cwd: ROOT,
    exclude: IGNORE_GLOBS,
  }).map((rel) => path.resolve(ROOT, rel))

  it(`scans at least one file (matched ${matchedFiles.length})`, () => {
    expect(matchedFiles.length).toBeGreaterThan(0)
  })

  it('has no String(error-name) violations', { timeout: 30_000 }, () => {
    const allViolations: Violation[] = []
    for (const abs of matchedFiles) {
      allViolations.push(...findStringErrorViolations(abs))
    }
    expect(allViolations).toEqual([])
  })

  it('catches a synthetic violation (sanity check on the matcher)', () => {
    const project = new Project({
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: true,
    })
    const sf = project.createSourceFile(
      'synthetic.ts',
      `
        function f() {
          try {
            doStuff()
          } catch (err) {
            console.log(String(err))
          }
        }
      `,
    )
    const found: Violation[] = []
    sf.forEachDescendant((node) => {
      if (node.getKind() !== SyntaxKind.CallExpression) return
      const call = node.asKindOrThrow(SyntaxKind.CallExpression)
      if (call.getExpression().getText() !== 'String') return
      const [arg] = call.getArguments()
      if (!arg || arg.getKind() !== SyntaxKind.Identifier) return
      const name = arg.getText()
      if (!ERROR_VAR_NAMES.has(name)) return
      found.push({ file: 'synthetic.ts', line: 0, text: call.getText() })
    })
    expect(found).toHaveLength(1)
  })
})
