# Release streams

Release streams は 1 つの repository の中で別々にリリースされるもの (Web、API、モバイルアプリなど) を分けて定義する設定。流れごとに判定方法 (`Branch` か `Tags`)、キー (ブランチ名かタグ名に当てる正規表現)、パスの条件 (glob、空ならすべての PR)、表示順を持つ。PR は変更ファイルがパスの条件に合う流れに属し、流れごとにリリース時刻が付く。repository を足すと組織の既定の設定で `default` の流れが 1 つ作られる。

## Sub-features

- `rs-list`: 流れの表 (Name / Method / Key / Path filter / Assigned PRs)。パスの条件が空なら `All files`
- `rs-add`: `Add stream` → dialog `Add release stream`。新しい流れの既定の判定方法は `Tags`
- `rs-preview`: dialog の `Preview` で、合うタグの数と最新のタグ、ブランチへマージされた PR の数、直近 500 件のマージ済み PR のうちパスの条件に合う数を出す。タグを一度も取得していない repository では `Tags have not been fetched ...`
- `rs-validate`: 正規表現として不正なタグのパターン (200 文字まで) と、同じ repository の中の名前の重複を dialog の中のエラーで断る
- `rs-edit` / `rs-delete`: 行の `Edit` / `Delete` (確認ダイアログ `Delete release stream`)
- `rs-unassigned`: すべての流れにパスの条件があるとき、どの条件にも合わない直近の PR を `PRs in no stream` に出す
- `rs-dashboard`: 流れが 2 つ以上ある repository では、Cycle Time (repository を選んだとき) と Deployed に combobox `Release stream` が出る。選ぶと URL に `stream=<id>` が付き、その流れに属する PR だけを流れのリリース時刻で数える
- `rs-repo-list`: Repositories の一覧の `Release streams` 列に、表示順で最初の流れと `+N more`

## How to get to it (user POV)

- Settings → Repositories → 行の `Actions for techtalk/frontend` → `Release streams`
- Settings → Repositories → 行の `Actions for techtalk/frontend` → `Settings` → `Edit stream`
- (絞り込み) Analysis → Cycle Time で repository を選ぶ、Throughput → Deployed

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- `techtalk/frontend` の流れが `default` (Branch / production) の 1 つだけ (seed の状態)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/release-streams.mjs`

- **一覧。** `/techtalk/settings/repositories` の row `techtalk/frontend` に `production`。button `Actions for techtalk/frontend` → menuitem `Release streams`。
- **追加と試し。** button `Add stream`、dialog の label `Name` に `web`、combobox で `tags`、`Tag pattern (regular expression)` に `^web-v`、`Path filter` に `apps/web/**`、`Display order` に `1`。button `Preview` で `Tags have not been fetched` が出る。
- **不正な正規表現。** パターンを `(` にして `Save`。dialog に `not a valid regular expression`。戻して `Save` で dialog が閉じ、row に `apps/web/**`。DB の `release_streams` が 2 行。
- **重複。** もう一度 `Add stream` で `web` / `Branch` / `main` を `Save`。`A stream named "web" already exists`。
- **編集。** row の button `Edit` で名前を `frontend-web` にして保存。DB の名前が変わる。
- **別の画面。** Repositories の row `techtalk/frontend` に `+1 more`。
- **削除。** row の button `Delete` → alertdialog の `Delete`。row が消え、DB が `default` だけに戻る。
- **証拠。** `repo-list-before`、`streams-page`、`add-preview`、`add-invalid`、`added`、`duplicate`、`repo-list-after-add`、`delete-confirm`、`deleted`、`db-before.json`、`db-after-add.json`、`db-after-edit.json`、`db-after-delete.json`。

ダッシュボードの絞り込み: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/release-stream-filter.mjs`

- **1 つなら出ない。** `/techtalk/analysis/cycle-time?repository=<frontend の id>&basis=release` と `/techtalk/throughput/deployed` に combobox `Release stream` が無い。
- **2 つ目を足す。** 設定画面で `mobile` (Branch / `release/mobile` / `apps/mobile/**`) を追加。
- **Cycle Time。** combobox `Release stream` → option `mobile`。URL に `stream=`、chip `Release stream mobile`。repository を外すと combobox が消える。
- **Deployed。** combobox `Release stream` に option `techtalk/frontend · default` と `techtalk/frontend · mobile`。選ぶと URL に `stream=`。
- **証拠。** `cycle-time-single-stream`、`cycle-time-before-stream`、`cycle-time-stream-selected`、`deployed-stream-selected`。

## Gotchas

- seed には PR と流れの対応 (`pull_request_release_streams`) が無いので、流れを選ぶと PR は 0 件になる。流れごとの数え方はユニットテストで確かめる
- seed には GitHub の raw データもタグも無いので、試しの数はすべて 0 で、`PRs in no stream` は出ない。パスで合う PR の数や未割り当ての一覧はユニットテストで確かめる
- 不正な正規表現と重複の保存は 400 を返すので、summary の `consoleErrors` に `Failed to load resource ... 400` が 2 件までは出てよい
- 同じ run でシナリオを 2 度流すと、途中で落ちた回の `web` が残り重複エラーになる。落ちたら stop して launch し直す
