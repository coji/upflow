#!/usr/bin/env node
/**
 * 公開面 (commit / PR / issue / コメント) に機密情報が混ざるのを止めるチェック。
 * ルール: docs/agent-rules/confidentiality.md
 *
 * 機密語のリスト (顧客名・テナント slug など) はリポジトリに置かない。次の 3 つを合わせて読む:
 *   - `.confidential-terms.cache.local`: SessionStart hook (fetch-confidential-terms.mjs) が本番から取ったもの
 *   - `.confidential-terms.local`: 手で足す語 (1 行 1 語、`#` はコメント)
 *   - 環境変数 `UPFLOW_CONFIDENTIAL_TERMS` (改行かカンマ区切り)
 * どちらのファイルも `*.local` として gitignore 済み。
 * リストがなくても、本番の ID や token の形をした文字列は組み込みのパターンで止める。
 *
 * Usage:
 *   node scripts/check-confidential.mjs --staged            # lefthook pre-commit
 *   node scripts/check-confidential.mjs --commit-msg <file> # lefthook commit-msg
 *   node scripts/check-confidential.mjs --claude-hook       # Claude Code PreToolUse (stdin JSON)
 *
 * 見つかったら exit 1 (--claude-hook は exit 2 = tool 呼び出しをブロック)。
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** 機密語のリストなしで止められる形。値そのものはリポジトリに書かない */
export const BUILTIN_PATTERNS = [
  {
    name: '実テナントの DB ファイル名 (tenant_<org-id>.db)',
    regex: /tenant_[A-Za-z0-9_-]{12,}\.db/,
  },
  { name: 'Fly のボリューム snapshot ID', regex: /\bvs_[A-Za-z0-9]{15,}\b/ },
  { name: 'Fly の API トークン', regex: /FlyV1 [A-Za-z0-9+/=_,-]{20,}/ },
]

/**
 * @param {string | undefined} fileText `.confidential-terms.local` の中身
 * @param {string | undefined} envText `UPFLOW_CONFIDENTIAL_TERMS` の値
 * @returns {string[]}
 */
export function parseTerms(fileText, envText) {
  const fromFile = (fileText ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'))
  const fromEnv = (envText ?? '')
    .split(/[\n,]/)
    .map((l) => l.trim())
    .filter((l) => l !== '')
  return [...new Set([...fromFile, ...fromEnv])]
}

/** @param {string} s */
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 英数字の語は前後が英数字でないときだけ一致させる (`acme` が `acmecorp` に当たらない)。
 * 日本語を含む語は部分一致。大文字小文字は区別しない。
 * @param {string} term
 */
export function termRegex(term) {
  const body = escapeRegExp(term)
  return /^[\x20-\x7e]+$/.test(term)
    ? new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`, 'i')
    : new RegExp(body, 'i')
}

/**
 * @param {string} text
 * @param {string[]} terms
 * @returns {{ rule: string, match: string }[]}
 */
export function findConfidential(text, terms) {
  /** @type {{ rule: string, match: string }[]} */
  const hits = []
  for (const { name, regex } of BUILTIN_PATTERNS) {
    const m = text.match(regex)
    if (m) hits.push({ rule: name, match: m[0] })
  }
  for (const term of terms) {
    const m = text.match(termRegex(term))
    if (m) hits.push({ rule: '機密語リスト', match: m[0] })
  }
  return hits
}

/** `git diff --cached` のうち追加された行だけ (削除行で止めない) */
export function addedLines(diff) {
  return diff
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .map((l) => l.slice(1))
    .join('\n')
}

/** Claude Code の tool 呼び出しのうち、検査するもの */
export function shouldInspectTool(toolName, toolInput) {
  if (toolName.startsWith('mcp__github__')) return true
  if (toolName === 'Bash') {
    const command = String(toolInput?.command ?? '')
    return /\bgit\s+(commit|push)\b|\bgh\s+(pr|issue|api)\b/.test(command)
  }
  return false
}

function repoRoot() {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
    }).trim()
  } catch {
    return process.cwd()
  }
}

/** 手で書くリストと、fetch-confidential-terms.mjs が本番から取ったリスト */
const TERM_FILES = [
  '.confidential-terms.local',
  '.confidential-terms.cache.local',
]

function loadTerms(root) {
  const fileText = TERM_FILES.map((name) => path.join(root, name))
    .filter((file) => fs.existsSync(file))
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n')
  return parseTerms(fileText, process.env.UPFLOW_CONFIDENTIAL_TERMS)
}

function stagedDiff(root) {
  return execFileSync('git', ['diff', '--cached', '-U0', '--no-color'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
}

function report(hits, where) {
  console.error(
    `\n機密情報らしき文字列が ${where} に含まれています。公開リポジトリには書けません:`,
  )
  for (const h of hits) console.error(`  - ${h.rule}: ${h.match}`)
  console.error(
    '\n「テナント A」などの placeholder に置き換えるか、値は会話の中だけで扱ってください。',
  )
  console.error('ルール: docs/agent-rules/confidentiality.md\n')
}

function main(argv) {
  const root = repoRoot()
  const terms = loadTerms(root)
  const mode = argv[0]

  if (mode === '--staged') {
    const hits = findConfidential(addedLines(stagedDiff(root)), terms)
    if (hits.length > 0) {
      report(hits, 'コミットする差分')
      return 1
    }
    return 0
  }

  if (mode === '--commit-msg') {
    const text = fs.readFileSync(argv[1], 'utf8')
    const hits = findConfidential(text, terms)
    if (hits.length > 0) {
      report(hits, 'コミットメッセージ')
      return 1
    }
    return 0
  }

  if (mode === '--claude-hook') {
    let payload
    try {
      payload = JSON.parse(fs.readFileSync(0, 'utf8'))
    } catch {
      return 0
    }
    const toolName = String(payload?.tool_name ?? '')
    const toolInput = payload?.tool_input ?? {}
    if (!shouldInspectTool(toolName, toolInput)) return 0
    let text = JSON.stringify(toolInput)
    if (
      toolName === 'Bash' &&
      /\bgit\s+commit\b/.test(String(toolInput.command))
    ) {
      try {
        text += `\n${addedLines(stagedDiff(root))}`
      } catch {
        // git の外で呼ばれたときは tool の入力だけを見る
      }
    }
    const hits = findConfidential(text, terms)
    if (hits.length > 0) {
      report(hits, `${toolName} の入力`)
      return 2
    }
    return 0
  }

  console.error(
    'Usage: check-confidential.mjs --staged | --commit-msg <file> | --claude-hook',
  )
  return 1
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exit(main(process.argv.slice(2)))
}
