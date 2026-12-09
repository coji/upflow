/**
 * PR サイズ判定 (Decisions API + 分類器 + flash フォールバック) の評価ハーネス。
 *
 *   sample  … 本番相当の tenant DB から評価用 PR を抜く (無作為 or サイズ均等)
 *   run     … サンプルに Decisions API と flash (generateContent) を実行し、回答をキャッシュする
 *   train   … キャッシュした回答で分類器を交差検証し、--write で app/services/llm/pr-size/size-model.json を書き換える
 *   report  … いまの size-model.json をサンプルで評価する (精度・Decisions で返す割合・レイテンシ・コスト)
 *
 * データ (サンプルと回答キャッシュ) は顧客データなので lab/classify/data/decisions/ (gitignore) に置く。
 * 手順は lab/README.md の「Decisions API によるサイズ判定」を参照。
 */
import Database from 'better-sqlite3'
import 'dotenv/config'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { getErrorMessageForLog } from '~/app/libs/error-message'
import { RISK_AREA_VALUES } from '~/app/libs/pr-size-prompt'
import { createGeminiClient } from '~/app/services/llm/gemini-client'
import {
  PRICING,
  RESPONSE_SCHEMA,
  SYSTEM_INSTRUCTION,
} from '~/app/services/llm/llm-classify'
import {
  DECISIONS_INPUT_PRICE,
  DECISIONS_QUESTIONS_VERSION,
  requestSizeDecisions,
  riskQuestionId,
  SIZES,
  type DecisionAnswers,
} from '~/app/services/llm/pr-size/decisions'
import {
  extractFeatures,
  FEATURE_NAMES,
} from '~/app/services/llm/pr-size/features'
import {
  loadSizeModel,
  predictSize,
  type SizeModel,
} from '~/app/services/llm/pr-size/size-model'
import {
  predictProba,
  trainSoftmaxRegression,
} from '~/app/services/llm/pr-size/softmax-regression'
import type { PRInput } from '~/app/services/llm/pr-xml'
import { DATA_DIR } from './judge-common'
import {
  exactRate,
  f1,
  foldAssignments,
  quadraticKappa,
  quantile,
  within1Rate,
} from './decisions-metrics'

const DECISIONS_DIR = path.join(DATA_DIR, 'decisions')
const MODEL_PATH = path.join('batch', 'lib', 'pr-size', 'size-model.json')
const FLASH_MODEL = 'gemini-3-flash-preview'
const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3, XL: 4 }

export interface SampleRow {
  number: number
  repository_id: string
  /** 本番に保存されているラベル (分類器の学習・評価の基準) */
  complexity: string
  /** 人が修正したラベル。あれば学習ではこちらを優先する */
  corrected_complexity: string | null
  risk_areas: string | null
  title: string
  author: string | null
  additions: number | null
  deletions: number | null
  changed_files: number | null
  body: string | null
  source_branch: string | null
  target_branch: string | null
  /** sqlite3 -json の出力では JSON 文字列のまま入る */
  files: string | PRInput['files'] | null
}

interface CachedResult {
  key: string
  method: 'decisions' | 'flash'
  /** decisions は質問のバージョン、flash はモデルとプロンプトのハッシュ */
  version: string
  answers?: DecisionAnswers
  label?: string
  riskAreas?: string[]
  latencyMs: number
  inputTokens: number
  outputTokens: number
  costUsd: number
}

const keyOf = (r: Pick<SampleRow, 'repository_id' | 'number'>) =>
  `${r.repository_id}#${r.number}`

const flashVersion = () =>
  `${FLASH_MODEL}@${createHash('sha256').update(SYSTEM_INSTRUCTION).digest('hex').slice(0, 8)}`

const resultsPathOf = (samplePath: string) =>
  samplePath.replace(/\.json$/, '') + '.results.jsonl'

function toPRInput(r: SampleRow): PRInput {
  const files =
    typeof r.files === 'string' ? JSON.parse(r.files) : (r.files ?? [])
  return {
    repositoryId: r.repository_id,
    number: r.number,
    title: r.title,
    author: r.author,
    body: r.body,
    sourceBranch: r.source_branch,
    targetBranch: r.target_branch,
    additions: r.additions,
    deletions: r.deletions,
    changedFiles: r.changed_files,
    files,
  }
}

function loadSample(p: string): SampleRow[] {
  return JSON.parse(fs.readFileSync(p, 'utf8')) as SampleRow[]
}

function loadResults(samplePath: string): CachedResult[] {
  const p = resultsPathOf(samplePath)
  if (!fs.existsSync(p)) return []
  return fs
    .readFileSync(p, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as CachedResult)
}

/** 現在の質問 / プロンプトのバージョンに一致する結果だけを key で引けるようにする */
function indexResults(results: CachedResult[]) {
  const dv = DECISIONS_QUESTIONS_VERSION
  const fv = flashVersion()
  const decisions = new Map<string, CachedResult>()
  const flash = new Map<string, CachedResult>()
  for (const r of results) {
    if (r.method === 'decisions' && r.version === dv) decisions.set(r.key, r)
    if (r.method === 'flash' && r.version === fv) flash.set(r.key, r)
  }
  return { decisions, flash }
}

// ---------- sample ----------

/** tenant DB から評価用 PR を抜く SQL。本番で直接流す場合も同じものを使う (--print-sql) */
export function buildSampleSql(opts: {
  mode: 'random' | 'stratified'
  n: number
  since: string
}) {
  const perLabel = Math.ceil(opts.n / SIZES.length)
  const since = opts.since.replace(/'/g, '')
  const base = `SELECT p.*, row_number() OVER (PARTITION BY p.complexity ORDER BY random()) AS rn
    FROM pull_requests p
    WHERE p.complexity IS NOT NULL AND p.pull_request_created_at >= '${since}'`
  const sampled =
    opts.mode === 'random'
      ? `SELECT * FROM (${base}) ORDER BY random() LIMIT ${opts.n}`
      : `SELECT * FROM (${base}) WHERE rn <= ${perLabel}`
  return `WITH s AS (${sampled})
SELECT s.number, s.repository_id, s.complexity, s.risk_areas, f.corrected_complexity,
  s.title, s.author, s.additions, s.deletions, s.changed_files,
  json_extract(g.pull_request, '$.body') AS body,
  json_extract(g.pull_request, '$.sourceBranch') AS source_branch,
  json_extract(g.pull_request, '$.targetBranch') AS target_branch,
  json_extract(g.pull_request, '$.files') AS files
FROM s
JOIN github_raw_data g ON g.repository_id = s.repository_id AND g.pull_request_number = s.number
LEFT JOIN pull_request_feedbacks f ON f.repository_id = s.repository_id AND f.pull_request_number = s.number`
}

function sample(opts: {
  org?: string
  mode: 'random' | 'stratified'
  n: number
  since: string
  name: string
  printSql: boolean
}) {
  const sql = buildSampleSql(opts)
  if (opts.printSql) {
    console.log(sql.replace(/\s*\n\s*/g, ' '))
    return
  }
  if (!opts.org) throw new Error('--org is required (or use --print-sql)')
  const db = new Database(path.join('data', `tenant_${opts.org}.db`), {
    readonly: true,
  })
  const rows = db.prepare(sql).all() as SampleRow[]
  db.close()
  fs.mkdirSync(DECISIONS_DIR, { recursive: true })
  const out = path.join(DECISIONS_DIR, `${opts.name}.json`)
  fs.writeFileSync(out, JSON.stringify(rows))
  console.log(`Wrote ${rows.length} PRs to ${out}`)
}

// ---------- run ----------

async function runFlash(apiKey: string, pr: PRInput) {
  const ai = createGeminiClient(apiKey)
  const { buildPRXml } = await import('~/app/services/llm/pr-xml')
  const started = performance.now()
  const res = await ai.models.generateContent({
    model: FLASH_MODEL,
    contents: `${buildPRXml(pr)}\n\nClassify this PR's review complexity.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      thinkingConfig: { thinkingBudget: 0 },
    },
  })
  const latencyMs = performance.now() - started
  const parsed = JSON.parse(res.text ?? '{}') as {
    complexity: string
    risk_areas?: string[]
  }
  const inputTokens = res.usageMetadata?.promptTokenCount ?? 0
  const outputTokens = res.usageMetadata?.candidatesTokenCount ?? 0
  const price = PRICING[FLASH_MODEL]
  return {
    label: parsed.complexity,
    riskAreas: parsed.risk_areas ?? [],
    latencyMs,
    inputTokens,
    outputTokens,
    costUsd: (inputTokens * price.input + outputTokens * price.output) / 1e6,
  }
}

async function runDecisions(apiKey: string, pr: PRInput) {
  const started = performance.now()
  const { answers, inputTokens } = await requestSizeDecisions(apiKey, pr)
  return {
    answers,
    latencyMs: performance.now() - started,
    inputTokens,
    outputTokens: 0,
    costUsd: (inputTokens * DECISIONS_INPUT_PRICE) / 1e6,
  }
}

async function run(opts: {
  sample: string
  methods: ('decisions' | 'flash')[]
  concurrency: number
  limit?: number
}) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('GEMINI_API_KEY is required')
  let rows = loadSample(opts.sample)
  if (opts.limit) rows = rows.slice(0, opts.limit)
  const out = resultsPathOf(opts.sample)
  const idx = indexResults(loadResults(opts.sample))
  for (const method of opts.methods) {
    const done = method === 'decisions' ? idx.decisions : idx.flash
    const version =
      method === 'decisions' ? DECISIONS_QUESTIONS_VERSION : flashVersion()
    const todo = rows.filter((r) => !done.has(keyOf(r)))
    console.log(`[${method} ${version}] ${todo.length} PRs to run`)
    let next = 0
    let failed = 0
    const worker = async () => {
      while (next < todo.length) {
        const row = todo[next++]
        for (let attempt = 0; ; attempt++) {
          try {
            const pr = toPRInput(row)
            const r =
              method === 'decisions'
                ? await runDecisions(apiKey, pr)
                : await runFlash(apiKey, pr)
            const line: CachedResult = {
              key: keyOf(row),
              method,
              version,
              ...r,
            }
            fs.appendFileSync(out, `${JSON.stringify(line)}\n`)
            break
          } catch (e) {
            if (attempt < 3) {
              await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
              continue
            }
            failed++
            console.warn(
              `[${method}] ${keyOf(row)}: ${getErrorMessageForLog(e)}`,
            )
            break
          }
        }
      }
    }
    await Promise.all(Array.from({ length: opts.concurrency }, worker))
    console.log(`[${method}] done, ${failed} failed (re-run to retry)`)
  }
}

// ---------- train / report の共通 ----------

interface Example {
  row: SampleRow
  features: number[]
  answers: DecisionAnswers
  /** 学習の正解: 人の修正があればそれ、なければ保存済みラベル */
  target: number
  stored: number
  human: number | null
  flash?: CachedResult
  decisions: CachedResult
}

function loadExamples(samplePaths: string[]): Example[] {
  const out: Example[] = []
  for (const p of samplePaths) {
    const idx = indexResults(loadResults(p))
    let missing = 0
    for (const row of loadSample(p)) {
      const d = idx.decisions.get(keyOf(row))
      if (!d?.answers) {
        missing++
        continue
      }
      const human = row.corrected_complexity
        ? RANK[row.corrected_complexity]
        : null
      out.push({
        row,
        features: extractFeatures(d.answers, {
          additions: row.additions,
          deletions: row.deletions,
          changedFiles: row.changed_files,
        }),
        answers: d.answers,
        target: human ?? RANK[row.complexity],
        stored: RANK[row.complexity],
        human,
        flash: idx.flash.get(keyOf(row)),
        decisions: d,
      })
    }
    if (missing > 0)
      console.warn(
        `${p}: ${missing} PRs have no decisions result for ${DECISIONS_QUESTIONS_VERSION}. Run \`run --methods decisions\` first.`,
      )
  }
  return out
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`

function sizeRow(label: string, pairs: [number, number][], extra = '') {
  return `| ${label} | ${pairs.length} | ${pct(exactRate(pairs))} | ${pct(within1Rate(pairs))} | ${quadraticKappa(pairs).toFixed(3)} |${extra}`
}

/** 予測 (確率) と flash 結果から、閾値ごとのハイブリッドの成績を表にする */
function hybridTable(
  examples: Example[],
  probs: number[][],
  thresholds: number[],
): string[] {
  const lines = [
    '| 方式 | n | 保存済みと完全一致 | ±1 以内 | QWK | Decisions で返す割合 |',
    '|---|---|---|---|---|---|',
  ]
  const pred = probs.map((p) => p.indexOf(Math.max(...p)))
  lines.push(
    sizeRow(
      '分類器のみ',
      examples.map((e, i) => [e.stored, pred[i]]),
      ' 100% |',
    ),
  )
  const withFlash = examples
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.flash?.label)
  if (withFlash.length === 0) {
    lines.push('', '(flash の結果が無いのでハイブリッドは評価していない)')
    return lines
  }
  lines.push(
    sizeRow(
      'flash 再実行',
      withFlash.map(({ e }) => [e.stored, RANK[e.flash!.label!]]),
      ' 0% |',
    ),
  )
  for (const th of thresholds) {
    let used = 0
    const pairs = withFlash.map(({ e, i }): [number, number] => {
      if (Math.max(...probs[i]) >= th) {
        used++
        return [e.stored, pred[i]]
      }
      return [e.stored, RANK[e.flash!.label!]]
    })
    lines.push(
      sizeRow(
        `ハイブリッド (確信度 ≥ ${th})`,
        pairs,
        ` ${pct(used / withFlash.length)} |`,
      ),
    )
  }
  return lines
}

function humanTable(examples: Example[], pred: number[]): string[] {
  const hs = examples
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.human !== null)
  if (hs.length === 0) return []
  const row = (label: string, pairs: [number, number][]) =>
    `| ${label} | ${pairs.length} | ${pct(exactRate(pairs))} | ${pct(within1Rate(pairs))} |`
  const lines = [
    '',
    '### 人の修正ラベルとの一致',
    '| 方式 | n | 完全一致 | ±1 以内 |',
    '|---|---|---|---|',
    row(
      '保存済みラベル',
      hs.map(({ e }) => [e.human!, e.stored]),
    ),
    row(
      '分類器',
      hs.map(({ e, i }) => [e.human!, pred[i]]),
    ),
  ]
  const fl = hs.filter(({ e }) => e.flash?.label)
  if (fl.length)
    lines.push(
      row(
        'flash 再実行',
        fl.map(({ e }) => [e.human!, RANK[e.flash!.label!]]),
      ),
    )
  return lines
}

function storedRisk(e: Example, area: string) {
  return (JSON.parse(e.row.risk_areas ?? '[]') as string[]).includes(area)
}

/** リスク領域ごとに、保存済みラベルとの F1 が最大になる yes の閾値を選ぶ */
function fitRiskThresholds(examples: Example[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const area of RISK_AREA_VALUES) {
    const truth = examples.map((e) => storedRisk(e, area))
    const scores = examples.map(
      (e) => e.answers[riskQuestionId(area)]?.noul ?? 0,
    )
    let best = { f: -1, th: 0.5 }
    for (let th = 0.1; th <= 0.9001; th += 0.05) {
      const f = f1(
        truth,
        scores.map((s) => s >= th),
      )
      if (f > best.f) best = { f, th: Math.round(th * 100) / 100 }
    }
    out[area] = best.th
  }
  return out
}

function riskTable(
  examples: Example[],
  thresholds: Record<string, number>,
): string[] {
  const lines = [
    '',
    '### リスク領域 (保存済みとの F1)',
    '| 領域 | 閾値 | Decisions | flash 再実行 |',
    '|---|---|---|---|',
  ]
  for (const area of RISK_AREA_VALUES) {
    const truth = examples.map((e) => storedRisk(e, area))
    const dec = f1(
      truth,
      examples.map(
        (e) => (e.answers[riskQuestionId(area)]?.noul ?? 0) >= thresholds[area],
      ),
    )
    const fl = examples.filter((e) => e.flash)
    const flF1 = fl.length
      ? f1(
          fl.map((e) => storedRisk(e, area)),
          fl.map((e) => (e.flash!.riskAreas ?? []).includes(area)),
        ).toFixed(2)
      : '-'
    lines.push(
      `| ${area} | ${thresholds[area]} | ${dec.toFixed(2)} | ${flF1} |`,
    )
  }
  return lines
}

// ---------- train ----------

function train(opts: {
  samples: string[]
  c: number
  folds: number
  threshold: number
  write: boolean
}) {
  const examples = loadExamples(opts.samples)
  if (examples.length < opts.folds * 10)
    throw new Error(`too few examples: ${examples.length}`)
  const X = examples.map((e) => e.features)
  const y = examples.map((e) => e.target)
  const folds = foldAssignments(examples.length, opts.folds)
  const cvProbs: number[][] = examples.map(() => [])
  for (let f = 0; f < opts.folds; f++) {
    const tr = examples.map((_, i) => i).filter((i) => folds[i] !== f)
    const m = trainSoftmaxRegression(
      tr.map((i) => X[i]),
      tr.map((i) => y[i]),
      SIZES.length,
      { c: opts.c },
    )
    examples.forEach((_, i) => {
      if (folds[i] === f) cvProbs[i] = predictProba(m, X[i])
    })
  }
  const riskThresholds = fitRiskThresholds(examples)
  const lines = [
    `## ${opts.folds}-fold 交差検証 (C=${opts.c}, questions ${DECISIONS_QUESTIONS_VERSION})`,
    '',
    ...hybridTable(examples, cvProbs, [0.5, 0.6, 0.7, 0.8]),
    ...humanTable(
      examples,
      cvProbs.map((p) => p.indexOf(Math.max(...p))),
    ),
    ...riskTable(examples, riskThresholds),
  ]
  for (const p of opts.samples) {
    const sub = examples
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => loadSample(p).some((r) => keyOf(r) === keyOf(e.row)))
    lines.push(
      '',
      `### ${path.basename(p)} だけで集計`,
      ...hybridTable(
        sub.map(({ e }) => e),
        sub.map(({ i }) => cvProbs[i]),
        [opts.threshold],
      ),
    )
  }
  console.log(lines.join('\n'))

  if (opts.write) {
    const full = trainSoftmaxRegression(X, y, SIZES.length, { c: opts.c })
    const prev = fs.existsSync(MODEL_PATH)
      ? (JSON.parse(fs.readFileSync(MODEL_PATH, 'utf8')) as SizeModel)
      : null
    const model: SizeModel = {
      version: `size-lr-${new Date().toISOString().slice(0, 10)}`,
      questionsVersion: DECISIONS_QUESTIONS_VERSION,
      trainedAt: new Date().toISOString(),
      featureNames: [...FEATURE_NAMES],
      classes: [...SIZES],
      confidenceThreshold: opts.threshold,
      riskThresholds,
      // 学習データ由来の件数・一致率は顧客データなのでリポジトリに残さない
      training: { c: opts.c, previousVersion: prev?.version ?? null },
      weights: full.weights.map((r) => r.map((w) => Number(w.toFixed(6)))),
      bias: full.bias.map((b) => Number(b.toFixed(6))),
    }
    fs.writeFileSync(MODEL_PATH, `${JSON.stringify(model, null, 2)}\n`)
    console.log(`\nWrote ${MODEL_PATH} (${model.version})`)
  }
}

// ---------- report ----------

function report(opts: { samples: string[] }) {
  const model = loadSizeModel(JSON.parse(fs.readFileSync(MODEL_PATH, 'utf8')))
  const examples = loadExamples(opts.samples)
  const preds = examples.map((e) =>
    predictSize(model, e.answers, {
      additions: e.row.additions,
      deletions: e.row.deletions,
      changedFiles: e.row.changed_files,
    }),
  )
  const probs = preds.map((p) => p.probabilities)
  const accepted = preds.filter(
    (p) => p.confidence >= model.confidenceThreshold,
  ).length
  const share = accepted / Math.max(1, examples.length)
  const dLat = examples.map((e) => e.decisions.latencyMs)
  const fl = examples.filter((e) => e.flash)
  const fLat = fl.map((e) => e.flash!.latencyMs)
  const avg = (xs: number[]) =>
    xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
  const dCost = avg(examples.map((e) => e.decisions.costUsd))
  const fCost = avg(fl.map((e) => e.flash!.costUsd))
  const lines = [
    `## ${model.version} (閾値 ${model.confidenceThreshold}) の評価`,
    '',
    '学習に使ったサンプルで評価すると成績は高めに出る。学習後に新しく抜いたサンプルで確かめること。',
    '',
    ...hybridTable(examples, probs, [model.confidenceThreshold]),
    ...humanTable(
      examples,
      preds.map((p) => RANK[p.size]),
    ),
    ...riskTable(examples, model.riskThresholds),
    '',
    '### 速度とコスト',
    `- Decisions: p50 ${quantile(dLat, 0.5).toFixed(0)}ms / p95 ${quantile(dLat, 0.95).toFixed(0)}ms, $${(dCost * 1000).toFixed(3)} / 1000 PR`,
    fl.length
      ? `- flash: p50 ${quantile(fLat, 0.5).toFixed(0)}ms / p95 ${quantile(fLat, 0.95).toFixed(0)}ms, $${(fCost * 1000).toFixed(3)} / 1000 PR`
      : '- flash: 結果なし',
    fl.length
      ? `- ハイブリッド: Decisions で返す割合 ${pct(share)}, $${((dCost + (1 - share) * fCost) * 1000).toFixed(3)} / 1000 PR`
      : '',
  ]
  console.log(lines.join('\n'))
}

// ---------- main ----------

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      org: { type: 'string' },
      mode: { type: 'string', default: 'random' },
      n: { type: 'string', default: '400' },
      since: { type: 'string', default: '2025-06-01' },
      name: { type: 'string' },
      'print-sql': { type: 'boolean', default: false },
      sample: { type: 'string', multiple: true },
      methods: { type: 'string', default: 'decisions,flash' },
      concurrency: { type: 'string', default: '6' },
      limit: { type: 'string' },
      c: { type: 'string', default: '0.1' },
      folds: { type: 'string', default: '5' },
      threshold: { type: 'string', default: '0.6' },
      write: { type: 'boolean', default: false },
    },
  })
  const samples = values.sample ?? []
  switch (positionals[0]) {
    case 'sample': {
      const mode = values.mode === 'stratified' ? 'stratified' : 'random'
      sample({
        org: values.org,
        mode,
        n: Number(values.n),
        since: values.since,
        name: values.name ?? `${mode}-${new Date().toISOString().slice(0, 10)}`,
        printSql: values['print-sql'],
      })
      return
    }
    case 'run':
      if (samples.length !== 1) throw new Error('run takes one --sample')
      await run({
        sample: samples[0],
        methods: values.methods.split(',') as ('decisions' | 'flash')[],
        concurrency: Number(values.concurrency),
        limit: values.limit ? Number(values.limit) : undefined,
      })
      return
    case 'train':
      if (samples.length === 0) throw new Error('--sample is required')
      train({
        samples,
        c: Number(values.c),
        folds: Number(values.folds),
        threshold: Number(values.threshold),
        write: values.write,
      })
      return
    case 'report':
      if (samples.length === 0) throw new Error('--sample is required')
      report({ samples })
      return
    default:
      console.error(
        'usage: pnpm tsx lab/classify/decisions.ts <sample|run|train|report> [options]',
      )
      process.exit(1)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main()
}
