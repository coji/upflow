import { describe, expect, test } from 'vitest'
import {
  addedLines,
  findConfidential,
  parseTerms,
  shouldInspectTool,
  termRegex,
} from './check-confidential.mjs'

// 検査対象の形をそのまま書くと、このファイル自体が pre-commit で止まるので組み立てる
const fakeTenantDb = `tenant_${'aB3_x-'.repeat(3)}.db`
const fakeSnapshot = `vs_${'Ab1'.repeat(6)}`
const fakeFlyToken = `FlyV1 fm2_${'x'.repeat(30)}`

describe('parseTerms', () => {
  test('ファイルの空行とコメントを捨て、環境変数のカンマと改行で分け、重複を除く', () => {
    expect(
      parseTerms('# 顧客\nacme\n\n  株式会社サンプル  \n', 'acme, beta\ngamma'),
    ).toEqual(['acme', '株式会社サンプル', 'beta', 'gamma'])
  })

  test('どちらもなければ空', () => {
    expect(parseTerms(undefined, undefined)).toEqual([])
  })
})

describe('termRegex', () => {
  test('英数字の語は単語の境界で一致し、大文字小文字を区別しない', () => {
    expect(termRegex('acme').test('see ACME data')).toBe(true)
    expect(termRegex('acme').test('org acme-prod')).toBe(true)
    expect(termRegex('acme').test('acmecorp')).toBe(false)
    expect(termRegex('acme').test('myacme')).toBe(false)
  })

  test('日本語を含む語は部分一致', () => {
    expect(termRegex('サンプル').test('株式会社サンプルの PR')).toBe(true)
  })

  test('正規表現の記号は文字として扱う', () => {
    expect(termRegex('a.b').test('axb')).toBe(false)
    expect(termRegex('a.b').test('a.b')).toBe(true)
  })
})

describe('findConfidential', () => {
  test('組み込みのパターンを見つける', () => {
    const hits = findConfidential(
      `${fakeTenantDb} ${fakeSnapshot} ${fakeFlyToken}`,
      [],
    )
    expect(hits.map((h) => h.match)).toEqual([
      fakeTenantDb,
      fakeSnapshot,
      expect.stringContaining('FlyV1 '),
    ])
  })

  test('placeholder や seed の DB 名では止めない', () => {
    expect(
      findConfidential(
        'tenant_<org-id>.db tenant_seed.db tenant_*.db --snapshot-id <snapshot-id>',
        [],
      ),
    ).toEqual([])
  })

  test('機密語リストの語を見つける', () => {
    expect(findConfidential('acme の実データでは', ['acme'])).toEqual([
      { rule: '機密語リスト', match: 'acme' },
    ])
  })
})

describe('addedLines', () => {
  test('追加行だけを返し、削除行とファイルヘッダーは捨てる', () => {
    const diff = [
      'diff --git a/x b/x',
      '--- a/x',
      '+++ b/x',
      '@@ -1 +1 @@',
      `-${fakeTenantDb}`,
      '+tenant_<org-id>.db',
    ].join('\n')
    expect(addedLines(diff)).toBe('tenant_<org-id>.db')
  })
})

describe('shouldInspectTool', () => {
  test('GitHub の MCP tool はすべて検査する', () => {
    expect(shouldInspectTool('mcp__github__create_pull_request', {})).toBe(true)
  })

  test('Bash は commit / push / gh の公開操作だけ検査する', () => {
    expect(shouldInspectTool('Bash', { command: 'git commit -m "x"' })).toBe(
      true,
    )
    expect(shouldInspectTool('Bash', { command: 'git push -u origin b' })).toBe(
      true,
    )
    expect(shouldInspectTool('Bash', { command: 'gh pr create' })).toBe(true)
    expect(shouldInspectTool('Bash', { command: 'git status' })).toBe(false)
  })

  test('ほかの tool は検査しない', () => {
    expect(shouldInspectTool('Read', { file_path: '/x' })).toBe(false)
  })
})
