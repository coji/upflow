# PR Filters

PR Filters は、タイトルかソースブランチに指定した文字列を含む PR を、Review Stacks・Throughput・Analysis のすべてから隠す設定。大文字小文字を区別しない部分一致で、行ごとに有効・無効を切り替えたり削除したりできる。隠された件数は Review Stacks・Throughput・Analysis の右上の hidden メニューに出る。Settings 全体が admin 専用。

## Sub-features

- `pf-add`: `Match against` (Title / Branch) とパターンを入れて `Add`。2 文字未満では `Add` が押せない
- `pf-effect`: 有効なフィルタに当たる PR が Review Stacks、Throughput、Analysis から消え、hidden メニューに `1 PR hidden` が出る
- `pf-toggle`: 行の switch で無効にすると PR が戻る
- `pf-duplicate`: 同じパターン (大文字小文字・前後の空白違いも) を足すと、パターンの欄の下に `This pattern is already registered for this target.` が出て、欄が `aria-invalid`。パターンを直すか、重複の相手のフィルタを消すとエラーは消える
- `pf-delete`: 行のゴミ箱ですぐ消え、toast `Deleted the filter “…”` の button `Undo` で消す前の状態 (有効・無効も) のまま戻る
- `pf-manage-link`: hidden メニューの `Manage filters…` からこの画面に来る (admin のみ)
- `pf-row-action`: PR の行の `More actions` → `Hide PRs by title…` で開く sheet `Hide PRs by title` の `Add filter` からも足せる (admin のみ。Review Stacks、Throughput、Feedbacks、Review Bottleneck の drill-down)

## How to get to it (user POV)

- Settings → sidebar の `PR Filters`
- Review Stacks・Throughput・Analysis 右上の hidden メニュー → `Manage filters…`
- PR の行の `More actions` → `Hide PRs by title…` (sheet で足すだけ。一覧はこの画面)

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- `pr_title_filters` が空 (seed の状態)
- `#102 Implement SSO login flow` が open

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/pr-filters.mjs`

- **前の状態。** `/techtalk/workload` に button `techtalk/backend#102 (In review)` と button `No PRs hidden. Choose which PRs to hide` がある。
- **入口。** button `No PRs hidden. Choose which PRs to hide` → menuitem `Manage filters…`。URL が `/techtalk/settings/pr-filters`、cell `No filters yet.`。
- **追加。** combobox `Match against` で `title`、textbox `Pattern` に 1 文字だけ入れると button `Add` が disabled。`SSO login` に直して `Add`。row `SSO login` が出て、その switch が checked。`sql('tenant', "select target, pattern, is_enabled from pr_title_filters ...")` が `title / SSO login / 1` を返す。
- **効果。** `/techtalk/workload` から `techtalk/backend#102 (In review)` が消え、button `1 PR hidden. Choose which PRs to hide` が出る。`/techtalk/throughput/ongoing` から link `Implement SSO login flow` が消える。`/techtalk/analysis/inventory` にも button `1 PR hidden. Choose which PRs to hide` が出る。
- **無効化。** row `SSO login` の switch を押す。checked でなくなり、DB の `is_enabled` が 0 になる。Review Stacks に `#102` が戻る。
- **重複。** textbox `Pattern` に `sso LOGIN` を入れて `Add`。text `This pattern is already registered for this target.` が出て、textbox が `aria-invalid="true"`。DB の行は 1 つのまま。
- **削除と取り消し。** row `SSO login` の button `Delete filter “SSO login”`。確認なしで cell `No filters yet.` が出て、DB の行も消える。toast の button `Undo` を押すと row が switch の checked でない (無効の) まま戻り、DB が `title / SSO login / 0`。もう一度 `Delete filter …` を押して片付ける。
- **証拠。** `before-review-stacks`、`filter-added`、`review-stacks-filtered`、`ongoing-filtered`、`inventory-filtered`、`review-stacks-after-disable`、`duplicate`、`filter-deleted-undo-toast`、`filter-restored`、`db-after-add.json`、`db-after-undo.json`、`db-after-delete.json`。

## Gotchas

- 行の switch は `Enable filter “…”`、ゴミ箱は `Delete filter “…”` という名前を持つ。row を名前で取ってから、その中で選ぶ
- `Undo` は toast の中にあり、10 秒で消える。押すまでに長い待ちを挟まない
- パターン入力の textbox の名前は placeholder で、`Match against` が `Branch` だと `e.g. release/` に変わる
- フィルタを残したまま他の journey を流すと、Throughput や Analysis の件数が変わる。journey の最後で必ず削除する
- `Add` は fetcher で送るので、画面が遷移しない。row が出るのを待ってから DB を見る
- hidden メニューの件数は PR Filters だけでなく PR の種類や Drafts で隠した分も足した数。seed では他に隠れる PR が無いので、フィルタ 1 件で `1 PR hidden` になる
- `pf-row-action` (行の `More actions` からの追加) はまだシナリオで操作していない
