import path from 'node:path'
import { Project, SyntaxKind } from 'ts-morph'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

const TENANT_FETCHER_FILES = [
  'app/routes/$orgSlug/+components/pr-block.tsx',
] as const

interface KeyViolation {
  file: string
  line: number
  keyText: string
}

function findUseFetcherKeyViolations(filePath: string): KeyViolation[] {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    skipFileDependencyResolution: true,
  })
  const sf = project.addSourceFileAtPath(path.resolve(ROOT, filePath))
  const violations: KeyViolation[] = []

  sf.forEachDescendant((node) => {
    if (node.getKind() !== SyntaxKind.CallExpression) return
    const call = node.asKindOrThrow(SyntaxKind.CallExpression)
    if (call.getExpression().getText() !== 'useFetcher') return

    const [arg] = call.getArguments()
    if (!arg || arg.getKind() !== SyntaxKind.ObjectLiteralExpression) return

    const obj = arg.asKindOrThrow(SyntaxKind.ObjectLiteralExpression)
    const keyProp = obj.getProperty('key')
    if (!keyProp) return

    const keyText = keyProp.getText()
    if (!keyText.includes('orgSlug')) {
      violations.push({
        file: filePath,
        line: call.getStartLineNumber(),
        keyText,
      })
    }
  })

  return violations
}

describe('Tenant-scoped useFetcher key must include orgSlug', () => {
  for (const filePath of TENANT_FETCHER_FILES) {
    it(`${filePath}`, () => {
      const violations = findUseFetcherKeyViolations(filePath)
      expect(violations).toEqual([])
    })
  }

  it('catches a synthetic violation (sanity check on the matcher)', () => {
    const project = new Project({
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: true,
    })
    const sf = project.createSourceFile(
      'synthetic.tsx',
      `
        import { useFetcher } from 'react-router'
        function X() {
          const f = useFetcher({ key: 'pr-popover:no-org-slug-here' })
          return null
        }
      `,
    )
    const violations: KeyViolation[] = []
    sf.forEachDescendant((node) => {
      if (node.getKind() !== SyntaxKind.CallExpression) return
      const call = node.asKindOrThrow(SyntaxKind.CallExpression)
      if (call.getExpression().getText() !== 'useFetcher') return
      const [arg] = call.getArguments()
      if (!arg || arg.getKind() !== SyntaxKind.ObjectLiteralExpression) return
      const obj = arg.asKindOrThrow(SyntaxKind.ObjectLiteralExpression)
      const keyProp = obj.getProperty('key')
      if (!keyProp) return
      const keyText = keyProp.getText()
      if (!keyText.includes('orgSlug')) {
        violations.push({ file: 'synthetic.tsx', line: 0, keyText })
      }
    })
    expect(violations).toHaveLength(1)
  })
})
