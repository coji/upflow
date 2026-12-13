# Settings のフォーム

Settings の各画面 (General、Integration、Members、Teams、Spreadsheet、Repositories) と `/admin/create` のフォームは、入力の誤りを欄のそばに組織の言語で出す。必須・形式の誤り、一意の重複 (チーム名、組織のスラッグ、PR フィルタ)、正規表現として読めないタグのパターンは保存しない。空のトークンは前のトークンのまま。値が前と同じなら「更新しました」とは言わず、変更が無かったと伝える。リポジトリの owner / repo は読むだけで、PR 一覧は検索とページ送りができる。PR ごとの画面は読める要約が主で、GitHub の元データと「GitHub と比べる」はシステム管理者 (superadmin) にだけ出る。

## Sub-features

- `st-general`: 組織名・リリースの検出方法とキー・タイムゾーン・経過時間の数え方・言語・定期同期。変更なしの保存は info の toast `Nothing changed. …`。空の組織名は `Required`。Tags で正規表現として読めないキーは欄のエラー
- `st-timezone`: タイムゾーンは検索付きの一覧。`Tokyo` や `New York` のように地名の一部でも見つかる
- `st-integration`: GitHub App の節が先で、未接続なら `Recommended`。保存済みの PAT があるときの空の保存は info の toast `Nothing changed`
- `st-export`: Sheet ID の欄はシートの URL をそのまま受け付け、ID だけを保存する。サービスアカウントの鍵 (JSON) を貼るかファイルで選ぶと、共有先のアドレス (`client_email`) が出る。鍵の欄は伏せ字で、保存後は空に戻り「設定済み」の placeholder になる。変更なしの保存は info の toast
- `st-members`: メンバーを外す確認に、外すと何が起きるか (すぐ入れなくなる、PR のデータは残る、GitHub Users で許可されたままなら次のログインで戻る) を書く
- `st-teams-dup`: 同じ名前のチームは欄のエラー
- `st-repo`: リポジトリの Settings タブは owner / repo を読むだけ (入力欄なし)。Pull Requests タブは 20 件ずつ、タイトル・作成者・`#番号` で検索
- `st-pull`: PR ごとの画面に状態・ブランチ・日時 (組織のタイムゾーン)・Cycle Time の内訳・変更の規模・レビュー。`Raw data (super admins only)` の節と `Compare with GitHub` は superadmin だけ
- `st-admin-slug`: `/admin/create` で使われているスラッグは欄のエラー

## How to get to it (user POV)

- Settings → sidebar の `General` / `Integration` / `Members` / `Teams` / `Spreadsheet` / `Repositories`
- Settings → Repositories → リポジトリ → タブ `Pull Requests` (行のタイトルで PR ごとの画面) / `Settings`
- user メニューの `Admin Panel` → `Create Organization` (`/admin/create`)

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- seed の状態 (チームなし、スプレッドシートの設定は空、連携は PAT)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/settings-forms.mjs`

- **General。** heading (level 1) `General`。何も変えず button `Save` → `Nothing changed. The values are the same as before.`、DB の `organization_settings` は前と同じ。textbox `Organization Name` を空にして `Save` → `Required`、欄が `aria-invalid=true`。combobox `Release Detection Method` → option `Tags`、textbox `Release Detection Key` に `^v(\d+` → `The tag pattern is not a valid regular expression …`、DB は前と同じ。
- **タイムゾーン。** combobox `Timezone` → combobox `Search by city or region (e.g. Tokyo)` に `Tokyo` → option `Asia/Tokyo`。`New York` → option `America/New_York`。
- **経過時間の数え方。** combobox `Count elapsed time in` → option `Calendar days …` → `Save` → `Organization settings saved`、DB の `organization_settings.duration_basis` が `calendar`。reload して同じ値で `Save` → `Nothing changed. …`、DB は変わらない。最後に `Business days …` に戻して保存。
- **Integration。** heading `Integration`、`Recommended`。何も入れず `Save` → `Nothing changed`、DB の `integrations` は前と同じ。
- **Spreadsheet。** heading `Spreadsheet`、`Once you enter a key, …`。label `Service account key (JSON)` の input は `type=password`。鍵でない JSON を入れて blur → `This is not a service account key (JSON). …`。textbox `Sheet ID` にシートの URL をそのまま、鍵に JSON を入れると、共有先のアドレスが出る。`Save` → `Spreadsheet settings saved`、Sheet ID の欄は URL から取り出した ID になり、鍵の欄は空。DB の `export_settings` に sheet_id・client_email・秘密鍵。もう一度 `Save` → `Nothing changed. …`。
- **Members。** button `Actions for Member User` → menuitem `Remove` → alertdialog `Remove Member` に 3 つの結果。`Cancel`。
- **Teams。** textbox `Team name` に同じ名前で 2 回 `Add` → `A team named "<name>" already exists`、欄が `aria-invalid=true`。最後にチームを消す。
- **Repository。** `/techtalk/settings/repositories/<frontend の id>/settings`: heading (level 1) `techtalk/frontend`、heading `GitHub repository`、textbox は 0 個。Pull Requests タブ: `23 pull requests total.`、`Page 1 of 2` → button `Go to next page` → `Page 2 of 2`。searchbox `Search pull requests` に `#101` → 行は 1 つ。一致しない語 → `No pull requests match “…”.`。
- **PR ごとの画面 (superadmin)。** #101 のタイトルの link → heading `Dates`、`Cycle Time`、`Raw data (super admins only)`、button `Compare with GitHub`。
- **`/admin/create` (組織の外なのでブラウザの言語 = 日本語)。** textbox `組織名`、`組織のスラッグ` に `techtalk`、button `作成` → 欄の下に `スラッグ「techtalk」はすでに使われています`。
- **証拠。** `general-no-changes`、`general-name-required`、`general-invalid-tag-pattern`、`general-timezone-search-tokyo`、`general-duration-basis-calendar`、`integration-empty-token`、`export-invalid-key`、`export-key-entered`、`export-saved`、`export-no-changes`、`members-remove-confirm`、`teams-duplicate`、`repository-settings-read-only`、`repository-pulls-page-1`、`repository-pulls-search-number`、`pull-detail-super-admin`、`admin-create-duplicate-slug` と DB の json。

## Gotchas

- `/test-login` は seed の admin (superadmin) しか通さない。組織の管理者 (superadmin でない) としての PR ごとの画面は、使い捨て DB の `users.role` を `user` にしてから drive し、終わったら `admin` に戻す。このときは `Raw data …` の節・`Compare with GitHub`・`Raw PR data (JSON)` が無く、`intent=compare` の POST は 403
- スプレッドシートの設定は画面から消せない。同じ run で次の journey を流すときは、`export_settings` が埋まっている前提で読む
- エラーの出た欄は、直した時点でエラーが消える。blur まで残すと、保存を押した瞬間にエラーが消えてボタンがずれ、1 回目の押下が空振りする (以前あった不具合)
- 失敗した保存は 400 を返すので、`summary.json` の `consoleErrors` に `Failed to load resource: … 400` が出る。これは想定どおり
