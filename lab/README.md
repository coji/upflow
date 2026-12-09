# Lab — 仮説検証環境

レビューボトルネック問題に対する仮説検証のためのサンドボックス。
データ取得→仮説→検証→評価のサイクルを素早く回す。

## 構成

```
lab/
├── fetch.ts              # データ取得 (GitHub API → lab/data/)
├── lib/
│   ├── github.ts         # Octokit GraphQL ラッパー
│   ├── db.ts             # DB接続 (app/services/db.server を再export)
│   ├── classify.ts       # PRサイズ分類 (影響度ベース)
│   └── llm-classify.ts   # LLMベースPR分類 (Gemini Flash)
├── data/                 # 取得データ (.gitignore)
├── experiments/          # 実験スクリプト
│   ├── 001-queue-visualization.ts
│   ├── 002-queue-throughput-correlation.ts
│   ├── 003-automerge-simulation.ts
│   └── 004-llm-classification-comparison.ts
└── output/               # 生成された可視化 HTML/JSON (コミット対象)
```

## 使い方

```bash
# 1. データ取得
pnpm lab:fetch                           # 全データ
pnpm tsx lab/fetch.ts --only events      # レビューイベントのみ
pnpm tsx lab/fetch.ts --only sizes       # PRサイズのみ
pnpm tsx lab/fetch.ts --refresh          # キャッシュ無視で再取得

# 2. 実験実行
pnpm tsx lab/experiments/001-queue-visualization.ts
pnpm tsx lab/experiments/002-queue-throughput-correlation.ts
pnpm tsx lab/experiments/003-automerge-simulation.ts

# 3. 可視化確認
pnpm lab:serve
open http://localhost:8787/review-queue-player.html
```

## 実験一覧

| #   | 名前                         | 内容                                        |
| --- | ---------------------------- | ------------------------------------------- |
| 001 | Queue Visualization          | レビューキューの人別蓄積を可視化            |
| 002 | Queue-Throughput Correlation | キューサイズとスループットの相関分析        |
| 003 | Automerge Simulation         | XS/S PR自動マージのキュー削減効果           |
| 004 | LLM Classification Compare   | Gemini Flash vs ルールベース分類比較        |
| 005 | LLM Automerge Simulation     | LLM分類ベースの自動マージ再シミュレーション |

## Classify — PR 分類のゴールデンセット管理 & 評価

`lab/classify/` に PR 分類の正解ラベル（golden set）を管理し、本番分類器を評価するツール群がある。

### サイクル

```
1. judge.ts       →  data/golden/golden.json          (LLMがPRを分類 → golden labels)
                      data/golden/archive/golden_*.json (控え)
2. evaluate.ts    →  data/evals/eval_*.json            (本番分類器 vs golden を比較)
3. compare.ts     →  stdout                            (2つの eval を並べて差分表示)
```

### judge.ts — ラベル生成（メイン）

1件ずつ `generateContent` で分類し、1件完了ごとに golden.json に追記保存する。Ctrl+C で途中停止しても完了分は残る。完了時にメタデータ付きのエンベロープ形式で保存し、アーカイブにも控えを保存する。

```bash
# 全サンプルファイル
pnpm tsx lab/classify/judge.ts

# 特定ファイルだけ / モデル指定 / 件数制限
pnpm tsx lab/classify/judge.ts --file s_sample.json
pnpm tsx lab/classify/judge.ts --model gemini-2.5-pro
pnpm tsx lab/classify/judge.ts --limit 10

# 途中から再開
pnpm tsx lab/classify/judge.ts --continue
```

### judge-batch.ts — Batch API でラベル生成（大量データ向け）

Gemini Batch Prediction API で PR を一括分類する。50% コスト削減＋レート制限回避。大量データ投入時に使う。

```bash
# 新規ジョブ投入
pnpm tsx lab/classify/judge-batch.ts

# ジョブの状態確認 / 再開 / キャンセル
pnpm tsx lab/classify/judge-batch.ts --status
pnpm tsx lab/classify/judge-batch.ts --resume
pnpm tsx lab/classify/judge-batch.ts --cancel
```

### evaluate.ts — 本番プロンプトの評価

golden.json を使って本番分類器（`app/services/llm/llm-classify.ts` のプロンプト）を評価する。
eval 結果には `promptHash`（プロンプトの SHA-256 先頭8文字）が含まれ、どのプロンプトでの結果か追跡できる。

```bash
# ゴールデンセット全体で分類器を評価
pnpm tsx lab/classify/evaluate.ts

# モデル指定 / 件数制限
pnpm tsx lab/classify/evaluate.ts --model gemini-3-flash-preview
pnpm tsx lab/classify/evaluate.ts --limit 50

# 前回の eval を途中から再開（同じ promptHash の最新 eval を探す）
pnpm tsx lab/classify/evaluate.ts --continue
```

### compare.ts — Eval 差分比較

2つの eval JSON を並べて差分を表示する。API 呼び出しなし。

```bash
pnpm tsx lab/classify/compare.ts data/evals/eval_A.json data/evals/eval_B.json
```

表示内容: accuracy / avgDrift のデルタ、per-class F1 のデルタ、改善・悪化した PR のリスト

## Decisions API によるサイズ判定 — 評価と再学習

本番の PR サイズ判定 (`app/services/llm/llm-classify.ts` の `hybrid`) は次の流れで動く。

1. Gemini Decisions API (`gemini-decision-1`) に、サイズを 3 通りの聞き方で、判定手順の各ステップ (リリースか・機械的な変更か・リスク領域) を yes/no で、1 リクエストでまとめて聞く (`app/services/llm/pr-size/decisions.ts`)
2. 回答の確率と PR の規模を特徴量にして、小さな分類器 (多クラスのロジスティック回帰) で最終サイズを出す (`features.ts`, `size-model.ts`, 重みは `size-model.json`)
3. 分類器の確信度が `confidenceThreshold` 未満の PR だけ、従来の generateContent (`gemini-3-flash-preview`) で判定し直す

Decisions API で決めた PR は理由文 (`complexity_reason`) が空になり、リスク領域は yes/no の確率を領域ごとの閾値 (`riskThresholds`) で切って出す。`PR_SIZE_CLASSIFIER=flash` で全件 generateContent に戻せる。

`lab/classify/decisions.ts` がこの判定の評価ハーネス。サンプルと回答キャッシュは顧客データなので `lab/classify/data/decisions/` (gitignore) に置き、件数や一致率を PR・コミットに書かない。

```bash
# 1. サンプルを作る (data/tenant_<org>.db から。無作為が既定、--mode stratified でサイズ均等)
pnpm tsx lab/classify/decisions.ts sample --org <org-id> --n 400 --name random-2027-01
#    本番で直接抜く場合は SQL を出して sqlite3 -readonly -json で流す (docs/agent-rules/production-access.md)
pnpm tsx lab/classify/decisions.ts sample --print-sql --n 140

# 2. Decisions API と flash を実行して回答をキャッシュ (<sample>.results.jsonl。途中で止めても再開できる)
pnpm tsx lab/classify/decisions.ts run --sample lab/classify/data/decisions/random-2027-01.json

# 3. いまの size-model.json を新しいサンプルで評価 (学習に使っていないデータで確かめる)
pnpm tsx lab/classify/decisions.ts report --sample lab/classify/data/decisions/random-2027-01.json

# 4. 精度が落ちていたら、手元の全サンプルで交差検証して学習し直す (--write で size-model.json を更新)
pnpm tsx lab/classify/decisions.ts train \
  --sample lab/classify/data/decisions/balanced-2026-12-08.json \
  --sample lab/classify/data/decisions/random-2027-01.json \
  --c 0.1 --threshold 0.6 [--write]
```

見る指標:

- **保存済みと完全一致 / QWK**: 本番に保存されたラベル (多くは flash の判定) との一致。QWK は 5 段階の順序を考慮した一致度で、大きく外すほど減点される
- **flash 再実行**: 同じ PR をいまの flash でもう一度判定した一致率。flash 自身の揺れがあるので、これが実質の上限
- **Decisions で返す割合**: 閾値を上げるほど精度は flash に近づき、速度とコストの効果は減る
- **人の修正ラベルとの一致**: ユーザーが UI で直したラベル。件数は少ないが、本当の正解に一番近い

変えるときの注意:

- 質問の文面 (`decisions.ts`) を変えたら `DECISIONS_QUESTIONS_VERSION` を上げる。古い回答キャッシュは使われなくなるので `run --methods decisions` で取り直してから `train --write` する。バージョンが合わないモデルは本番で読み込まれず、全件 flash にフォールバックする
- flash のプロンプト (`SYSTEM_INSTRUCTION`) を変えると flash の結果キャッシュも無効になる (プロンプトのハッシュで区別している)
- 特徴量 (`features.ts`) を変えたら学習し直す。`featureNames` が合わないモデルは読み込まれない

## 新しい実験の追加

1. `lab/experiments/NNN-description.ts` を作成
2. `lab/data/` からデータを読み、`lab/output/` に結果を書く
3. この README の実験一覧を更新
