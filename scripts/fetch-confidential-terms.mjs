#!/usr/bin/env node
/**
 * 本番 DB から機密語 (組織 ID・slug・組織名・GitHub の org 名) を読み取り専用で取り、
 * gitignore 済みの `.confidential-terms.cache.local` に書く。check-confidential.mjs がこれを読む。
 * ルール: docs/agent-rules/confidentiality.md
 *
 * Claude Code の SessionStart hook から呼ぶ。`FLY_API_TOKEN` がない環境
 * (本番に触れない環境) や取得に失敗したときは、何もせずに exit 0 で終わる。
 * 取った語は標準出力にもログにも出さない。
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { termRegex } from './check-confidential.mjs'

export const CACHE_FILE = '.confidential-terms.cache.local'

/** 1 行 1 組織: id | slug | name | GitHub の org 名 (カンマ区切り) */
const QUERY =
  "select o.id, o.slug, o.name, coalesce(group_concat(l.github_org, ','), '') " +
  'from organizations o left join github_app_links l on l.organization_id = o.id ' +
  'group by o.id'

/**
 * sqlite3 の出力 (`|` 区切り) から語を取り出す。slug か名前が seed にある組織
 * (開発用の組織と自社) は、その組織の語をまとめて除く。
 * @param {string} output sqlite3 の出力
 * @param {string} seedText db/seed.ts の中身
 * @returns {string[]}
 */
export function extractTerms(output, seedText) {
  const terms = []
  for (const line of output.split('\n')) {
    if (line.trim() === '') continue
    const [id = '', slug = '', name = '', githubOrgs = ''] = line.split('|')
    const inSeed = [slug, name]
      .filter((v) => v.trim() !== '')
      .some((v) => termRegex(v.trim()).test(seedText))
    if (inSeed) continue
    terms.push(id, slug, name, ...githubOrgs.split(','))
  }
  return [
    ...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 3)),
  ].sort()
}

/** @param {unknown} machines `fly machines list --json` の結果 */
export function pickMachineId(machines) {
  if (!Array.isArray(machines) || machines.length === 0) return undefined
  const started = machines.find((m) => m?.state === 'started')
  return (started ?? machines[0])?.id
}

function run(cmd, args) {
  return execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 30_000,
  })
}

function main() {
  if (!process.env.FLY_API_TOKEN) return
  const app = process.env.FLY_APP ?? 'upflow'
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

  const machineId = pickMachineId(
    JSON.parse(run('fly', ['machines', 'list', '-a', app, '--json'])),
  )
  if (!machineId) return

  const output = run('fly', [
    'machine',
    'exec',
    machineId,
    '-a',
    app,
    `sqlite3 -readonly /upflow/data/data.db "${QUERY}"`,
  ])
  const seedText = fs.readFileSync(path.join(root, 'db/seed.ts'), 'utf8')
  const terms = extractTerms(output, seedText)
  if (terms.length === 0) return

  const file = path.join(root, CACHE_FILE)
  fs.writeFileSync(
    file,
    `# 本番から自動取得 (${new Date().toISOString()})。手で編集しない\n${terms.join('\n')}\n`,
    { mode: 0o600 },
  )
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main()
  } catch {
    // 本番に届かない・トークンが切れたなどは黙って飛ばす (セッションの開始を止めない)
  }
  process.exit(0)
}
