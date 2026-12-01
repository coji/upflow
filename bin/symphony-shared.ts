import { type ChildProcess, spawn } from 'node:child_process'
import {
  closeSync,
  fstatSync,
  openSync,
  readSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { join } from 'node:path'

export const REPO = 'coji/upflow'
export const TAKT_WORKFLOW = 'spec-implement-accept'
export const BUDGET_MS = 90 * 60 * 1000

export const LABEL = {
  ready: 'symphony:ready',
  running: 'symphony:running',
  inReview: 'symphony:in-review',
  failed: 'symphony:failed',
} as const

export interface IssueRef {
  number: number
  title: string
  url: string
  createdAt: string
}

export interface RunResult {
  code: number
  stdout: string
  stderr: string
}

export interface RunOptions {
  input?: string
  streamPrefix?: string
  /**
   * When false, do not buffer stdout/stderr in memory. Returned strings
   * are empty.
   * Default true.
   */
  captureOutput?: boolean
  /**
   * Invoked once with the live child handle right after spawn. Errors
   * thrown here are swallowed so they cannot abort the run.
   */
  onChild?: (child: ChildProcess) => void
  /**
   * Invoked once per complete stdout line (newline-terminated; the line
   * passed in does not include the trailing `\n`). A trailing partial
   * line gets flushed on child close.
   */
  onStdoutLine?: (line: string) => void
  /**
   * Environment for the spawned process. When omitted the child
   * inherits the parent's process.env.
   */
  env?: NodeJS.ProcessEnv
}

export async function run(
  cmd: string,
  args: readonly string[],
  opts: RunOptions = {},
): Promise<RunResult> {
  const capture = opts.captureOutput !== false
  return await new Promise<RunResult>((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: opts.env,
    })
    if (opts.onChild) {
      try {
        opts.onChild(child)
      } catch {}
    }
    let stdout = ''
    let stderr = ''
    let lineBuf = ''
    const LINE_BUF_CAP = 1024 * 1024
    const emitLines = (chunk: string) => {
      if (!opts.onStdoutLine) return
      lineBuf += chunk
      let nl = lineBuf.indexOf('\n')
      while (nl !== -1) {
        const line = lineBuf.slice(0, nl)
        lineBuf = lineBuf.slice(nl + 1)
        try {
          opts.onStdoutLine(line)
        } catch {}
        nl = lineBuf.indexOf('\n')
      }
      if (lineBuf.length > LINE_BUF_CAP) {
        lineBuf = lineBuf.slice(-LINE_BUF_CAP)
      }
    }
    child.stdout.on('data', (chunk: Buffer) => {
      const s = chunk.toString('utf-8')
      if (capture) stdout += s
      if (opts.streamPrefix) process.stdout.write(`${opts.streamPrefix}${s}`)
      emitLines(s)
    })
    child.stderr.on('data', (chunk: Buffer) => {
      const s = chunk.toString('utf-8')
      if (capture) stderr += s
      if (opts.streamPrefix) process.stderr.write(`${opts.streamPrefix}${s}`)
    })
    child.on('error', (err) => reject(err))
    child.on('close', (code) => {
      if (opts.onStdoutLine && lineBuf.length > 0) {
        try {
          opts.onStdoutLine(lineBuf)
        } catch {}
        lineBuf = ''
      }
      resolve({ code: code ?? -1, stdout, stderr })
    })
    if (opts.input !== undefined) {
      child.stdin.end(opts.input)
    } else {
      child.stdin.end()
    }
  })
}

async function gh(args: readonly string[], input?: string): Promise<string> {
  const r = await run('gh', args, { input })
  if (r.code !== 0) {
    throw new Error(`gh ${args.join(' ')} failed (${r.code}): ${r.stderr}`)
  }
  return r.stdout
}

export async function ghIssueList(label: string): Promise<IssueRef[]> {
  const json = await gh([
    'issue',
    'list',
    '--repo',
    REPO,
    '--state',
    'open',
    '--label',
    label,
    '--json',
    'number,title,url,createdAt',
    '--limit',
    '20',
  ])
  const list = JSON.parse(json) as IssueRef[]
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function ghAddLabel(issue: number, label: string): Promise<void> {
  await gh([
    'issue',
    'edit',
    String(issue),
    '--repo',
    REPO,
    '--add-label',
    label,
  ])
}

export async function ghRemoveLabel(
  issue: number,
  label: string,
): Promise<void> {
  await gh([
    'issue',
    'edit',
    String(issue),
    '--repo',
    REPO,
    '--remove-label',
    label,
  ])
}

export async function ghComment(issue: number, body: string): Promise<void> {
  await gh(
    ['issue', 'comment', String(issue), '--repo', REPO, '--body-file', '-'],
    body,
  )
}

async function ghComments(issue: number): Promise<{ body: string }[]> {
  const json = await gh([
    'issue',
    'view',
    String(issue),
    '--repo',
    REPO,
    '--json',
    'comments',
  ])
  const parsed = JSON.parse(json) as { comments: { body: string }[] }
  return parsed.comments
}

export async function usedBudgetMs(issue: number): Promise<number> {
  const comments = await ghComments(issue)
  let total = 0
  for (const c of comments) {
    const m = c.body.match(/symphony:elapsed_ms=(\d+)/)
    if (m) total += Number.parseInt(m[1], 10)
  }
  return total
}

export interface TaktOutcome {
  outcome: 'success' | 'failure_transient' | 'failure_deterministic'
  reason: string
  elapsedMs: number
}

export type TaktMetaStatus =
  | 'completed'
  | 'failed'
  | 'running'
  | 'aborted'
  | 'startup_failed'
  | 'budget_exceeded'
  | 'preflight_failed'

export function classifyTakt(args: {
  metaStatus: TaktMetaStatus
  superviseReport: string
  implementReport?: string
  elapsedMs: number
  iterations?: number
  preflightFailedAt?: string
}): TaktOutcome {
  const {
    metaStatus,
    superviseReport,
    implementReport,
    elapsedMs,
    iterations,
    preflightFailedAt,
  } = args
  if (metaStatus === 'preflight_failed') {
    return {
      outcome: 'failure_transient',
      reason: preflightFailedAt
        ? `symphony preflight failed at: ${preflightFailedAt}`
        : 'symphony preflight failed before takt was invoked',
      elapsedMs,
    }
  }
  if (metaStatus === 'startup_failed') {
    return {
      outcome: 'failure_transient',
      reason: 'takt did not produce a run meta.json (startup failed)',
      elapsedMs,
    }
  }
  if (metaStatus === 'budget_exceeded') {
    return {
      outcome: 'failure_deterministic',
      reason: 'takt run exceeded per-issue budget without finishing',
      elapsedMs,
    }
  }
  if (
    metaStatus === 'failed' ||
    metaStatus === 'running' ||
    metaStatus === 'aborted'
  ) {
    const implementMarker = implementReport
      ? extractImplementJudgment(implementReport)
      : undefined
    if (implementMarker === 'BLOCKED') {
      const why = extractImplementWhy(implementReport ?? '')
      return {
        outcome: 'failure_deterministic',
        reason: `takt implement judgment: BLOCKED${why ? ` — ${why.slice(0, 200)}` : ''}`,
        elapsedMs,
      }
    }
    return {
      outcome: 'failure_transient',
      reason: `takt meta.status=${metaStatus} after polling (iterations=${iterations ?? '?'})`,
      elapsedMs,
    }
  }
  const judgment = superviseReport.match(
    /^##\s*Judgment:\s*(COMPLETE|FIX|SPEC_REVIEW)\b/im,
  )?.[1]
  if (judgment === undefined) {
    return {
      outcome: 'failure_transient',
      reason: `takt meta.status=${metaStatus} but supervise report had no \`## Judgment:\` marker`,
      elapsedMs,
    }
  }
  if (judgment === 'COMPLETE') {
    return {
      outcome: 'success',
      reason: 'takt supervise judgment: COMPLETE',
      elapsedMs,
    }
  }
  const remaining = superviseReport.match(
    /Remaining Issues[^\n]*\n+([\s\S]*?)(\n## |$)/i,
  )
  const tail = remaining?.[1]?.trim() ?? ''
  return {
    outcome: 'failure_deterministic',
    reason: `takt supervise judgment: ${judgment}${tail ? ` — ${tail.slice(0, 200)}` : ''}`,
    elapsedMs,
  }
}

function extractImplementJudgment(
  report: string,
): 'COMPLETED' | 'BLOCKED' | undefined {
  const m = report.match(/^##\s*Implement:\s*(COMPLETED|BLOCKED)\b/im)
  return m?.[1] as 'COMPLETED' | 'BLOCKED' | undefined
}

function extractImplementWhy(report: string): string {
  return extractMarkdownSection(report, 'Why')
}

export function elapsedMarker(elapsedMs: number): string {
  return `<!-- symphony:elapsed_ms=${elapsedMs} -->`
}

export function isValidTaktBranch(branch: string): boolean {
  return /^takt\/issue-\d+-[A-Za-z0-9_.-]+$/.test(branch)
}

function extractMarkdownSection(markdown: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const headingRe = new RegExp(`^##\\s*${escaped}\\b[^\\n]*\\n+`, 'im')
  const match = markdown.match(headingRe)
  if (match?.index === undefined) return ''
  const after = markdown.slice(match.index + match[0].length)
  const next = after.match(/\n##\s/)
  return (next?.index === undefined ? after : after.slice(0, next.index)).trim()
}

export function runError(r: RunResult): string {
  return r.stderr.trim() || r.stdout.trim() || `exit ${r.code}`
}

export function formatDeliveryCommitMessage(
  issueNumber: number,
  issueTitle: string,
): string {
  return [
    issueTitle,
    '',
    `Generated by symphony pipeline for issue #${issueNumber}.`,
    '',
    `Closes #${issueNumber}`,
    '',
    'Co-Authored-By: Symphony <noreply@symphony.local>',
  ].join('\n')
}

export function formatDeliveryPrBody(args: {
  issueNumber: number
  implementReport: string
  superviseReport: string
}): string {
  const implementSummary =
    extractMarkdownSection(args.implementReport, 'Summary') ||
    '(no Summary section in implement-report.md)'
  const superviseSummary =
    extractMarkdownSection(args.superviseReport, 'Summary') ||
    '(no Summary section in supervise-report.md)'
  return [
    `🤖 Generated by Symphony pipeline for issue #${args.issueNumber}.`,
    '',
    '## Summary',
    '',
    implementSummary,
    '',
    '## Verdict (supervise)',
    '',
    superviseSummary,
    '',
    '## Test plan',
    '',
    '- [x] takt acceptance step approved the diff',
    '- [x] takt simplify step ran without regression',
    '- [x] takt supervise judgment: COMPLETE',
    '- [ ] human reviewer confirms the diff matches the issue spec',
    '',
    `Closes #${args.issueNumber}`,
  ].join('\n')
}

export function sleep(ms: number): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

/**
 * Critical for env vars that drive `setInterval` /
 * `setTimeout` — bare `Number(process.env.X)` returns NaN for malformed
 * input, which Node clamps to 1 ms and turns into a busy loop.
 */
export function parseFiniteNumberEnv(
  name: string,
  opts: { fallback: number; min?: number; max?: number },
): number {
  const raw = process.env[name]
  if (raw === undefined) return opts.fallback
  const parsed = Number(raw)
  const inRange =
    Number.isFinite(parsed) &&
    (opts.min === undefined || parsed >= opts.min) &&
    (opts.max === undefined || parsed <= opts.max)
  if (!inRange) {
    const range = `${opts.min ?? '-∞'}..${opts.max ?? '∞'}`
    console.warn(
      `[env] ignoring ${name}=${raw} (must be a finite number in ${range}); falling back to ${opts.fallback}`,
    )
    return opts.fallback
  }
  return parsed
}

function pickLatestFile(
  dir: string,
  nameMatches: (name: string) => boolean,
): string | null {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return null
  }
  const candidates: Array<{ full: string; mtime: number }> = []
  for (const e of entries) {
    if (!e.isFile() || !nameMatches(e.name)) continue
    const full = join(dir, e.name)
    try {
      candidates.push({ full, mtime: statSync(full).mtimeMs })
    } catch {
      continue
    }
  }
  candidates.sort((a, b) => b.mtime - a.mtime)
  return candidates[0]?.full ?? null
}

interface JsonlEvent {
  type?: string
  timestamp?: string
  endTime?: string
}

export interface LatestJsonlEvent {
  type: string | null
  timestamp: string | null
}

export function readLatestJsonlEvent(runDir: string): LatestJsonlEvent | null {
  const logsDir = join(runDir, 'logs')
  const latestPath = pickLatestFile(logsDir, (n) => n.endsWith('.jsonl'))
  if (latestPath === null) return null
  let fd: number
  try {
    fd = openSync(latestPath, 'r')
  } catch {
    return null
  }
  try {
    const stat = fstatSync(fd)
    const len = Math.min(stat.size, 64 * 1024)
    if (len === 0) return null
    const buf = Buffer.alloc(len)
    readSync(fd, buf, 0, len, stat.size - len)
    const tail = buf.toString('utf-8')
    const lines = tail.split('\n').filter((l) => l.length > 0)
    const last = lines[lines.length - 1]
    if (last === undefined) return null
    const j = JSON.parse(last) as JsonlEvent
    return { type: j.type ?? null, timestamp: j.timestamp ?? j.endTime ?? null }
  } catch {
    return null
  } finally {
    closeSync(fd)
  }
}
