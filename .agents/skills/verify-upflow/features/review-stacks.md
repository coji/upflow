# Review Stacks

Review Stacks は org のトップ画面で、メンバーごとに「自分が書いた open の PR」と「自分にレビュー依頼が来ている PR」を丸の列で並べ、偏りを見せる。丸を押すと PR の概要が popover で出て、名前を押すとそのメンバーの詳細に入る。

## Sub-features

- `rs-redirect`: `/techtalk` を開くと `/techtalk/workload` に移る
- `rs-columns`: `Authored PRs (open)` と `Review Queue (pending)` の 2 列に、メンバーと件数と PR の丸が並ぶ
- `rs-popover`: PR の丸を押すと PR のタイトルなどが popover に出る
- `rs-drilldown`: メンバー名から `/techtalk/workload/<login>` に入り、`← Review Stacks` で戻る
- `rs-team-people`: チームを選び、そのチームに所属 (リーダー / メンバー / オブザーバー) する人がいると、`Review Queue (pending)` が 2 つに分かれる。上はチームの人で、他チームの PR から来た依頼も含めて全部出る (他チームの PR は経過日数の色のまま小さな点で描かれ、その人の行でチームの PR の後ろに少し間を空けて並ぶ。button 名と popover に `Other team's PR (<チーム名>)`。上限の破線は合計で引く。リーダーとオブザーバーは名前の下に役割)。上の見出し `Team members` は下の `Outside reviewers` があるときだけ出る。下は見出し `Outside reviewers` と注記 `Only this team's PRs are shown` の後に、チームの PR に依頼が来ているチーム外の人。チームの PR だけが出て、残りは `+N on other teams` の件数だけ (上限の破線は無い)。チームに人がいないときと、チームを選んでいないときは今までどおり 1 つ
- `rs-hidden-menu`: 右上の hidden メニュー (button `No PRs hidden. Choose which PRs to hide` / `N PR(s) hidden. Choose which PRs to hide`) で隠す理由 (`Release PRs`、`Template merges`、`Dependency updates`、`Drafts`、`Title / branch filters`) を切り替える。`Drafts` はいつも出る。`Title / branch filters` は有効な PR Filter があるときだけ、`Release PRs` / `Template merges` / `Dependency updates` は件数があるか既定から切り替えたときだけ出る (seed では `Drafts 2` だけ)。何も隠していないと `Show all PRs` は無効。同じメニューは drill-down、Throughput、Analysis にもある

## How to get to it (user POV)

- ログイン直後、または org を選んだとき (`/techtalk`)
- sidebar の Workload → `Review Stacks`
- メンバーの詳細画面の `← Review Stacks`

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- seed の open PR `#101`-`#108` がそのまま

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/review-stacks.mjs`

- **トップを開く。** `page.goto('/techtalk')`。URL が `/techtalk/workload` になり、heading `Review Stacks` (level 1)、heading `Authored PRs (open)` と `Review Queue (pending)` が出る。
- **PR の丸。** button `techtalk/frontend#101 (In review)` と、draft の button `techtalk/frontend#107 (In review, Draft)` が見える。同じ PR が両方の列に出るので `.first()` で選ぶ。
- **hidden メニュー。** button `No PRs hidden. Choose which PRs to hide` を押す。menuitemcheckbox `Drafts` と menuitem `Show all PRs` が出る。`Escape` で閉じる。
- **popover。** button `techtalk/backend#102 (In review)` を押す。role `dialog` に `Implement SSO login flow` が出る。`Escape` で閉じる。
- **drill-down。** link `/Alice Chen$/` を押す。URL が `/techtalk/workload/alice`、heading `Alice Chen` (level 1)、見出しの下に `alice · Open PRs 2 · Review Queue 4` が出る。link `← Review Stacks` で戻る。
- **証拠。** `review-stacks` (hidden メニューを開いた状態)、`pr-popover`、`drill-down-alice` の 3 枚。

チームの人とチーム外のレビュアー (日本語の画面): `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/review-stacks-team-people.mjs`。`SHOTS_DIR=<dir>` を付けると、説明用の screenshot を deviceScaleFactor 2 で 2 枚 (`01-review-stacks-team`、`02-other-team-popover`) 別に残す。

Preconditions: 上と同じに加えて `teams` が空、組織の言語が `en`。

- **日本語にしてチームを作る。** [Teams](./teams.md) のメンバーの journey と同じ操作で `Verify Web` (alice リーダー、charlie メンバー、diana オブザーバー) と `Verify Platform` (bob、evan メンバー) を作る。DB の `team_memberships` が 5 行。
- **チームの人。** `/techtalk/workload?team=<Verify Web の id>`。レビュー待ちの列の alice の行に `リーダー` と件数 `4`、button `techtalk/backend#102 (レビュー中)、他チームの PR (Verify Platform)` と `techtalk/backend#104 (レビュー中)、他チームの PR` (#104 の作成者 diana はオブザーバーだけなので、どのチームにも入らない)。separator `上限` はページに 1 つで、alice の行にある。diana の行に `オブザーバー` と、`他チームの PR` の付いた button が 2 つ。
- **チーム外のレビュアー。** heading `チーム外のレビュアー`。bob の行に button が 2 つ (#101、#108)、separator は無い。他チームの #104 は bob が依頼のあとにレビュー (修正依頼) を出しているので待ちに数えず、`+N 件 (他チーム)` も出ない。evan (Verify Web の PR に依頼が無い) の link は無い。凡例に `他チームの PR`。
- **popover。** button `techtalk/backend#102 (レビュー中)、他チームの PR (Verify Platform)` を押す。dialog の先頭に `他チームの PR (Verify Platform)`、続いて `Implement SSO login flow`。
- **すべてのチーム。** `/techtalk/workload`。heading `チーム外のレビュアー` も、`他チームの PR` の付いた button も無い。
- **後片付け。** 2 つのチームを削除 (所属も消える) し、言語を `English` に戻す。
- **証拠。** `review-stacks-web`、`other-team-popover`、`review-stacks-all-teams`、`db-memberships.json`。

## Gotchas

- `/techtalk` の heading は redirect の後に出る。URL を `/workload$` で待ってから見出しを見る
- 丸の accessible name は `<owner>/<repo>#<number> (<状態>[, Draft])`。状態の文言 (`In review`、`Approved` など) が変わると handle も変わる
- drill-down では draft の印が名前に付かない (Review Stacks では `#103` が `(In review, Draft)`、`/workload/alice` では `(In review)`)。drill-down で draft を確かめる journey はこの違いに注意する
- メンバーの link と作者の名前の頭は avatar。GitHub の画像が読めれば alt の login (`alice Alice Chen`)、読めなければ頭 2 文字 (`al Alice Chen`) になるので、名前の部分 (`/Alice Chen$/`) で選ぶ
- drill-down の `Current Load` の `Authored` と件数は別の要素で、`getByText('Authored 2')` では取れない。件数は見出しの下の 1 行で確かめる
- チームは URL の `?team=<team id>` か、sidebar のチーム切り替えが書く cookie で選ばれる (両方あれば URL が勝ち、存在しない id は無視)。チームを選ぶと丸の列の点線 (1 人あたりの上限) はそのチームの Limit、選ばなければチームの Limit の最大値、チームが無ければ 2。Teams の journey の後は作ったチームを消してから流す
- チームの人の行は他チームの PR も出すので、チームを選んだ画面で「この PR は無い」と確かめるときは `作成した PR (オープン)` の列だけで見るか、button 名の `、他チームの PR` で区別する
- チームのメンバーを足す sheet の役割の Select は、前に選んだ値が残る。人ごとに役割を選び直す
