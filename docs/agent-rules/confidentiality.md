# 機密情報の扱い (NDA 配慮)

upflow は複数の顧客テナントの実データを扱う。NDA があるため、顧客名・テナント識別子・顧客データ由来の具体数値を **外部から見える面に書かない**。

**このリポジトリ (`coji/upflow`) は公開リポジトリ**。PR・commit・issue・コメント・docs は世界中から読め、消しても fork や編集履歴、検索エンジンのキャッシュに残る。

## いちばん大事なルール

**本番 (Fly の DB、ログ、管理画面) から得た情報は、会話 (チャット・スレッド) の中だけで扱う**。PR / commit / issue / コメント / docs / コードのコメント / テストの fixture には、件数や比率などの集計値も含めて書かない。

- 顧客を指すときは「テナント A」「テナント B」のような placeholder を使う。placeholder に件数や比率を添えない (「テナント A (約 N 件)」は NG)
- 調査結果を残したいときは、結論だけを抽象化して書く (「release PR が無視できない割合で混ざる」)
- 生の値をあとで見返したいときは、ローカルの `data/` など gitignore 済みの場所に置くか、会話に残す

## 公開面 vs 内部のみ

| 面                                        | 誰が見るか                                      | 機密情報を書いて良いか                                     |
| ----------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| GitHub PR description                     | 公開リポなら世界中 / 非公開リポでもメンバー全員 | ❌ 書かない                                                |
| GitHub commit message                     | 同上 (git log に永続)                           | ❌ 書かない                                                |
| `docs/` 配下                              | 同上                                            | ❌ 書かない                                                |
| README / `.github/`                       | 同上                                            | ❌ 書かない                                                |
| GitHub issue 本文・コメント               | 同上                                            | ❌ 書かない (公開リポジトリの issue は内部ではない)        |
| CLAUDE.md / docs/agent-rules/             | 同上 (リポに含まれる)                           | ❌ 書かない (例として挙げる場合は「顧客 A」のように匿名化) |
| ローカルファイル (`data/`, `.takt/logs/`) | 自分のマシンのみ                                | ✅ 制限なし                                                |
| Claude のスレッド / チャット              | 依頼者と Claude のみ                            | ✅ 可 (集計を基本に。生の行は依頼されたときだけ)           |

`data/` `.takt/logs/` `.takt/state/` 等のローカル成果物は `.gitignore` に入っているので git に上がらない前提。新しいローカルディレクトリを作るときは `.gitignore` を確認する。

## 機密の定義

以下を「機密」と扱う:

1. **顧客名・テナント slug**
   - データベース上の `organizations.slug` の値、社名、社内プロジェクト名はすべて機密と扱う
   - シードデータの `seed-admin` 等の運用 slug は対象外 (`app/libs/reserved-slugs.ts` 参照)
2. **顧客 ID**
   - tenant DB のファイル名 (`tenant_<id>.db` の `<id>`)
   - `organizations.id`、`members.id` 等の内部 ID
   - 組織数・メンバー数・リポジトリ数など、本番の規模が分かる値
3. **顧客データ由来の具体数値**
   - PR 数、ユーザー数、特定の比率、所要時間の生値 (median、平均、p90、p99 等)
   - 「ある実テナントで観測された値」と読める数値はすべて機密
4. **顧客の人物名**
   - `pull_requests.author`、`pull_request_reviews.reviewer` の値
   - GitHub username も機密に含める (社内の人かは外部から判別困難なため)

## 抽象化のルール

機密を出さずに同じ趣旨を伝える書き換え:

| 元の表現 (NG)                                 | 抽象化後 (OK)                                            |
| --------------------------------------------- | -------------------------------------------------------- |
| 「<顧客slug> データでは」                     | 「実テナントの計測では」「ある実テナントの実データでは」 |
| 「<顧客slug> では PR 数 N 件」                | 「数千〜万件規模の実テナントでは」                       |
| 「median X日、p90 Y日」                       | 「中央値は SLA 内だが上位 10% は数日単位で外れる」       |
| 「上位 10% が cycle time の N% を作っている」 | 「上位の遅い側 PR が cycle time の大半を占める」         |
| 「author <名前> が PR N 件」                  | 「特定 author に投稿が偏っている」                       |
| 具体的なリポジトリ名                          | 「対象リポジトリの 1 つ」                                |

詳細値が必要な議論は会話の中で行う。公開リポジトリの issue や RDD は「内部」ではないので、詳細値の置き場にしない。

## 防御の階層

1. **意識** (本ドキュメント + CLAUDE.md のポインタ): self-review 時に思い出す
2. **仕組み** (`scripts/check-confidential.mjs`): 物理的にブロックする
   - lefthook の pre-commit (追加された行) と commit-msg で動く
   - Claude Code の PreToolUse hook (`.claude/settings.json`) で、GitHub の MCP tool の入力 (PR 本文・issue・コメント・ファイル) と、`git commit` / `git push` / `gh pr|issue|api` の Bash を検査する
   - 組み込みのパターンで、実テナントの DB ファイル名・Fly の snapshot ID・Fly のトークンを止める
   - 顧客名・テナント slug・組織 ID・GitHub の org 名は **リポジトリの外** のリストで止める。リストの語をリポジトリに書いてはいけない
     - **自動**: Claude Code の SessionStart hook が `scripts/fetch-confidential-terms.mjs` を呼び、`FLY_API_TOKEN` があれば本番 DB から読み取り専用で取って `.confidential-terms.cache.local` (gitignore 済み) に書く。seed にある組織 (開発用と自社) は除く。トークンがない環境や取得に失敗したときは何もしない。取った語は出力しない
     - **手動 (任意)**: 本番にない語を足すときは `.confidential-terms.local` (1 行 1 語) か環境変数 `UPFLOW_CONFIDENTIAL_TERMS` (カンマか改行区切り)。自動のリストと合わせて使う

仕組みは綴りの揺れや言い換え、数値は止められない。数値は 1 の意識で防ぐ。

## 違反したときの対応

外部公開面に機密を書いてしまったら:

1. **即修正**: docs / PR description / commit message を抽象化版に書き換える
2. **コミット履歴に残った場合の判断**: PR description / docs ファイルの修正が最優先。コミットメッセージの履歴 rewrite (force-push) は破壊的なのでユーザー確認の上で実施
3. **再発防止**: auto memory に失敗事例として記録 (`feedback_nda_<context>.md`)。同じ文脈で次回トリガーされる
4. **物理防御の更新**: 本番の組織に由来する語は自動で入る。それ以外の語なら `.confidential-terms.local` に足す
5. **issue / PR 本文を直したとき**: GitHub は編集前の版を編集履歴として誰でも見られる形で残す。リポジトリの owner が編集履歴から該当の版を削除する

## 参考

- 業界の AI ガードレール 3 層モデル (input / output / runtime) のうち、本書は output 層の手動運用を扱う
- M&A NDA に AI 条項を入れる動きが 2026 年から標準化しつつある (機密情報を AI に渡さない条項、データ保持型ツールの利用制限等)
- 関連: [docs/practices/code-review/ai-human-split.md](../practices/code-review/ai-human-split.md) — AI レビューに何を渡すかも本ルールに従う
