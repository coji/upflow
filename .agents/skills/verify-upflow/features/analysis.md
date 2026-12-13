# Analysis

Analysis は 3 か月などの期間で PR の流れを分析するグラフ群。Cycle Time は最初のコミットからマージまで (`Until merge`) かリリースまで (`Until release`、Deploy も含む) の時間を段階に分けて週ごとに見せ、週・作成者・リポジトリ・リリース日を押すと全パネルがそれで絞られる。Review Bottleneck はレビュー待ちの山と PR サイズ・WIP との関係、Inventory は滞留している PR の量、Feedbacks はメンバーが PR のサイズ分類を直した記録を見せる。PR Filters で隠した PR はどの画面からも外れる。

## Sub-features

- `an-cycle-time`: 週ごとの積み上げグラフ、段階の割合、Insights、作者ごとの表 (段階ごとの値をヒートマップで塗り、最後に `All authors` の総計行)、`Pull Requests` の全件一覧 (列見出しで並べ替え、20 件ずつ)
- `an-cycle-crossfilter`: グラフの週、作者の名前 (作者の表と PR 一覧)、PR 一覧のリポジトリ、`By Release` の日付を押すと、URL に `week=` / `author=` / `repository=` / `release=` が入り、上の chip (`Remove <kind> filter: <値>`) と `N of M PRs` が出て全パネルが絞られる。押したパネル自体は絞らずに選択を強調する。週かリリース日で絞っている間は前期間との比較を出さない。chip の × か、chip が 2 つ以上あるときに出る `Clear all` で外す
- `an-cycle-basis`: radio `Until merge` / `Until release`。release では URL に `basis=release`、Deploy の列と `By Release` の表 (ヒートマップと `All releases` の総計行) が出て、週はリリース日で区切る。旧 `/analysis/releases` はここに転送する
- `an-cycle-metric`: `Median` / `Average` の切り替え
- `an-cycle-filters`: repository と期間の combobox。URL に `repository=` と `period=` が入る (既定の 3 か月と All repositories のときは消える)
- `an-cycle-team`: sidebar のチーム切り替えで、開いたままの Cycle Time の中身がそのチームの PR に入れ替わる。切り替えは cookie を書いて URL を変えずに再読み込みする (週・作成者・リリース日の絞り込みは再読み込みしないが、URL が同じ再読み込みは省かない)
- `an-reviews`: Review Queue Trend、WIP Count vs Review Time、PR Size Distribution & Review Time
- `an-reviews-period`: 期間の combobox (既定 3 か月、`All time` あり)
- `an-inventory`: 滞留している PR の量の推移。期間 (既定 6 か月) と switch `Exclude bots` (既定 on)、`Unreviewed only` (既定 off)
- `an-feedbacks`: PR サイズの訂正の一覧と集計カード。期間は既定 1 か月

## How to get to it (user POV)

- sidebar の Analysis → `Cycle Time` / `Release Cycle Time` / `Review Bottleneck` / `Inventory` / `Feedbacks`

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- PR Filters にフィルタが無い

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/analysis.mjs`

- **Cycle Time。** sidebar の link `Cycle Time`。heading `Cycle Time` (level 1)、`Weekly Cycle Time Trend`、list `Time per stage` (工程の流れ)、作者の表に row `/^\S+ Alice Chen \d/` が出る。radio `Median` が checked。
- **集計を切り替える。** radio `Average` を押す。`Average` が checked になり、URL に `metric=average` が入る。
- **期間と repository。** `3 months` と出ている combobox で option `1 month`。URL に `period=1`、説明文が `1 month of PR cycle time ...` になる。`All repositories` の combobox で option `techtalk/frontend`。URL に `repository=` が入り、chip `Remove repository filter: techtalk/frontend` が出る。
- **クリックで絞る。** 作者の表で Alice Chen の名前を押す。URL に `author=`、chip `Remove author filter: Alice Chen` と `N of M PRs` が出て、その名前の button が `aria-pressed=true`。グラフの週をホバーしてから押すと URL に `week=`、chip `Remove week merged filter: ...` が出る。chip を押すと外れる。
- **リリース基準。** radio `Until release`。URL に `basis=release`、説明文が `... (first commit → release) ...`、`By Release` の表が出る。作者の chip は残る。表の最初の日付 (button) を押すと URL に `release=`、chip `Remove release filter: ...`、KPI に `No comparison while a week or release is selected`。`Clear all` で全部外れる。`/analysis/releases?period=1` は `basis=release&period=1` の Cycle Time に転送される。sidebar では link `Release Cycle Time` だけが `data-active=true` になり、`Cycle Time` を押すとマージ基準 (`Until merge`) に戻って点く側が入れ替わる。seed は 7 日ごとにリリースした想定で、直近 2 日以内にマージした PR は未リリース
- **Review Bottleneck。** sidebar の link `Review Bottleneck`。heading `Review Bottleneck` (level 1)、`Review Queue Trend`、`WIP Count vs Review Time`、`PR Size Distribution & Review Time` が出る。期間の combobox で option `All time`。URL に `period=all` が入る。
- **Inventory。** sidebar の link `Inventory`。URL が `/analysis/inventory`、heading `Inventory` (level 1)、combobox に `6 months`、switch `Exclude bots` が checked。switch `Unreviewed only` を押すと URL に `unreviewedOnly=1` が入る。
- **Feedbacks。** sidebar の link `Feedbacks`。URL が `/analysis/feedbacks`、heading `Feedbacks` (level 1)、説明文 `Corrections team members made to PR size classifications.`。seed には訂正が無いので、空のカードと表の代わりに `No size corrections in this period` と作り方の説明、link `Open Merged` が出る (table は 0 個)。
- **証拠。** `cycle-time-3-months`、`cycle-time-average`、`cycle-time-1-month-frontend`、`cycle-time-author-filter`、`cycle-time-release-filtered`、`review-bottleneck`、`review-bottleneck-all-time`、`inventory`、`feedbacks`。

チーム切り替えのシナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/cycle-time-team-switch.mjs`。メンバーも repository も無いチーム `Verify Empty` を作り、Cycle Time を開いたまま切り替えると URL は変わらず row `/^\S+ Alice Chen \d/` が消え、`All Teams` に戻すと出る。最後に Settings → Teams から `Verify Empty` を消して seed の状態に戻す。Preconditions: 上と同じに加えて `Verify Empty` という名前のチームが無い。証拠: `all-teams`、`empty-team`、`back-to-all-teams`、`db-team.json`。

## Gotchas

- グラフ (role `application`) の中の数値は ARIA snapshot にテキストで出るが、描画の細部は screenshot で見る
- グラフの軸と絞り込みの chip の日付は組織の言語で `formatDate` の `monthDay` の形に出る (英語 `Aug 31`、日本語 `8月31日`)。ブラウザの locale には従わない
- sidebar の link を押した直後は前の画面の heading が残っている。level 1 の heading だけで待つと前の画面で通ってしまうので、URL と heading の名前の両方で待つ
- 期間の combobox は accessible name `Period` (日本語 `期間`)、repository の combobox は `Filter by repository` (日本語 `リポジトリで絞り込む`)。option は portal に出る role `option`
- 作者の表の行の名前の頭は avatar (alt の login か、画像が読めないときの頭 2 文字)。`Pull Requests` の表の行にも名前が出るので、`/Alice Chen/` だけでは複数に当たる
- recharts の棒は描画時に伸びるアニメーションがある。フルページの screenshot は viewport を変えてアニメーションを最初からやり直させるので、棒が 0 の高さで写ることがある。グラフを見たいときは待ってから viewport の screenshot を撮る
- グラフの週は recharts の tooltip の位置で決まる。`mouse.click` だけでは週が決まらないので、先に `mouse.move` でホバーする。`.recharts-surface` は凡例のアイコンにも付くので、グラフの位置は `.recharts-wrapper` で取る
- `By Release` の行は日付 (英語 `Nov 24`、日本語 `11月24日`) と PR 数で始まる。URL の `release=` は `YYYY-MM-DD` のまま。PR 一覧の行は `#番号` で始まる
- 所要時間は大きさに合わせて `45m` / `5.3h` / `2.1d` と単位が変わる。日数の文字列に一致させない
- Feedbacks に行を出すには PR ごとの画面でサイズを直す必要があり、まだシナリオに無い。seed の状態では空の表までしか確かめていない
