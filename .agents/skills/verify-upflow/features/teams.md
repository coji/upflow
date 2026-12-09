# Teams

Teams は人と repository をまとめるチームを作る設定。チームには並び順と、1 人が同時に抱えてよい PR の数 (Limit、既定 2) と、メンバー (GitHub ユーザー × 役割 `Leader` / `Member` / `Observer` × 開始日) がある。PR は作成者が Leader か Member として所属するチームに入り、どこにも所属していなければ repository のチームに入る (Observer は振り分けに使わない)。チームが 1 つでもあると、sidebar のチーム切り替え (`All Teams` / チーム名) と Repositories の一覧の絞り込みが出る。ダッシュボードは URL の `?team=<team id>` か、チーム切り替えが書く cookie で絞られる。

## Sub-features

- `tm-add`: チーム名を入れて `Add`。Limit は 2、Order は 0 で作られる
- `tm-edit`: 表のセルを押して名前・Order・Limit をその場で直す。Enter か blur で保存、Escape で取り消し
- `tm-delete`: 行のゴミ箱 → 確認ダイアログ `Delete Team` の `Delete`。メンバーの所属も消える
- `tm-members`: 行の `N members` (1 人なら `1 member`) で sheet `<チーム名> members` が開く。GitHub ユーザーを選んで役割と開始日 (既定は組織のタイムゾーンの今日、未来は選べない) を決めて `Add`。すでに所属している人は選択肢で無効になる
- `tm-role`: sheet の行の役割の Select を変えると、今の所属が今の時刻で閉じ、新しい役割の所属が今から始まる (DB には両方残る)。今の行が今日 (組織のタイムゾーン) 始まったものなら、その日のうちの直しとして行の役割をそのまま書き換え、直前の行と同じ役割に戻したときは 2 行を 1 行にまとめ直す。toast は `<表示名> の役割を<前>から<後>に変更しました`。開始日の列は役割が変わってもチームに入った日のままで、役割が後から変わったときは下に `<日付> から<役割>` が出る
- `tm-remove`: sheet の行のゴミ箱 → 確認ダイアログ `Remove from team` で `Leaves on` (既定は今日、チームに入った日より前は選べず、サーバーも断る) を選んで `Remove`。その日の 0 時からチームを外れる。最後の役割変更より前の日を選ぶと、その前の行がその日で終わり、後の行は期間が空 (一度も効かなかった扱い) になる。行は DB に残る
- `tm-gh-column`: Settings → GitHub Users の `Teams` 列に、今の所属が `<チーム名> (<役割>)` で出る。Member は役割を付けずチーム名だけ (Review Stacks と同じ)

## How to get to it (user POV)

- Settings → sidebar の `Teams`
- Settings → Teams → 行の `N members` (メンバーの管理)
- Settings → GitHub Users の `Teams` 列 (読むだけ)
- (チームを使う側) sidebar のチーム切り替え、Repositories の一覧の絞り込みと行ごとのチーム割り当て

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- `teams` が空 (seed の状態)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/teams.mjs`

- **追加。** Settings の link `Teams`。heading `Teams`、textbox `Enter team name` に `Verify Platform`、button `Add`。row `Verify Platform` が出る。`sql('tenant', "select name, display_order, personal_limit from teams ...")` が `Verify Platform / 0 / 2` を返す。
- **その場編集。** row の中の button `2` (exact) を押すと spinbutton に変わる。`3` を入れて Enter。button `3` に戻り、DB の `personal_limit` が 3。もう一度押して `9` を入れ Escape すると `3` のまま。button `Verify Platform` (exact) を押すと textbox に変わる。`Verify Platform 2` を入れて Enter。DB が `Verify Platform 2 / 0 / 3`。
- **チーム切り替え。** sidebar に `All Teams` と出ている combobox がある。
- **残ることを確かめる。** reload しても row `Verify Platform 2` がある。
- **削除。** row `Verify Platform 2` の最後の button (ゴミ箱)。alertdialog `Delete Team` の button `Delete`。cell `No teams registered yet.` が出て、DB の行も消える。
- **証拠。** `team-added`、`team-edited`、`delete-confirm`、`team-deleted`、`db-after-add.json`、`db-after-edit.json`、`db-after-delete.json`。

メンバーのシナリオ (日本語の画面): `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/team-members.mjs`。`SHOTS_DIR=<dir>` を付けると、説明用の screenshot を deviceScaleFactor 2 で 3 枚 (`01-team-members-sheet`、`02-remove-confirm`、`03-github-users-teams`) 別に残す。

Preconditions: 上と同じに加えて `team_memberships` が空、組織の言語が `en`。

- **日本語にする。** [Language](./language.md) と同じ操作で `日本語` にする。
- **チームを作る。** link `チーム` (exact)。説明 `PR は、作成者がリーダーかメンバーとして所属するチームに入ります。…` が出る。textbox `チーム名を入力` に `Verify Platform`、button `追加`。row の中に button `0 人`。
- **sheet。** button `0 人` → dialog `Verify Platform のメンバー`、`メンバーはまだいません。…`。
- **追加。** dialog の中の combobox `GitHub ユーザー` → placeholder `名前かログイン名で検索` に `alice` → option `/Alice Chen/` → button `追加`。続けて `bob` を combobox `役割` (exact) の option `オブザーバー` で追加。row `/Alice Chen/` と `/Bob Smith/` が出る。DB の 2 行は `effective_from` が Asia/Tokyo の今日 0 時の UTC、`effective_to` が NULL。もう一度 `alice` を検索すると option が `aria-disabled=true`。
- **役割の変更。** combobox `Alice Chen の役割` → option `リーダー`。toast `Alice Chen の役割をメンバーからリーダーに変更しました`。alice は今日入ったので、DB の alice は 1 行のまま role が leader に変わる (別の日に入った人の分割は unit test で確かめる)。
- **外す。** button `Bob Smith をチームから外す` → alertdialog `チームから外す`、label `外れる日` の値が今日 → button `外す`。row が消え、DB の bob の `effective_to` が今日 0 時 (開始と同じなので一度も効かなかった扱い)。Escape で sheet を閉じると button `1 人`。
- **別の画面 1。** sidebar の link `/GitHub ユーザー$/`。columnheader `チーム`、row `alice` に `Verify Platform (リーダー)`、row `bob` には無い。
- **別の画面 2。** `/techtalk/workload?team=<team id>`。作成した PR に `techtalk/frontend#101` と `techtalk/backend#106` (alice) があり、`techtalk/backend#102` (bob) は無い。どの repository にもチームが無くても、作成者の所属で入る。#102 は alice が受けているレビュー依頼としてレビュー待ちの列にだけ出て、button 名の末尾が `、他チームの PR` になる。
- **後片付け。** チームを削除 (所属も消える) し、言語を `English` に戻す。
- **証拠。** `team-added`、`members-empty`、`picker-in-team`、`role-changed`、`remove-confirm`、`member-removed`、`github-users-teams`、`review-stacks-team`、`db-after-add.json`、`db-after-role-change.json`、`db-after-remove.json`。

## Gotchas

- ゴミ箱の button には accessible name が無い。row の中の最後の button を選ぶ (前の 4 つは名前・Order・Limit のセルの button と `N members` の button)
- その場編集の input には accessible name が無い。row の中の `textbox` (名前) か `spinbutton` (Order、Limit) を選ぶ。セルの button は値が名前なので、`0` や `2` はページ全体では他と重なる。row の中で `exact: true` で選ぶ
- Limit は 1 以上の整数、名前は空にできない。不正な値はセルがサーバーの値に戻る
- チームを残すと Review Stacks の上限の点線と Repositories の絞り込みが変わる。journey の最後で削除する
- 確認ダイアログが開いている間は、後ろの表全体が aria-hidden になる。行が「無い」ことはダイアログが閉じてから確かめる (閉じる前だと削除の完了を待たずに通ってしまう)
- 役割の Select は追加フォームにも各行にもある。追加フォームのものは `役割` を `exact: true` で、行のものは `<表示名> の役割` で選ぶ
- GitHub Users の sidebar の link は名前の頭に GitHub のアイコンの alt (`GitHub`) が付く。`/GitHub ユーザー$/` で選ぶ
- 選択肢の検索は名前か login の部分一致。追加したメンバーの行は役割を変えると id が変わる (新しい行になる)
