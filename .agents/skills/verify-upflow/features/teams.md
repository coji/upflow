# Teams

Teams は repository をまとめるチームを作る設定。チームには並び順と、1 人が同時に抱えてよい PR の数 (Limit、既定 2) がある。チームが 1 つでもあると、sidebar のチーム切り替え (`All Teams` / チーム名) と Repositories の一覧の絞り込みが出る。ダッシュボードは URL の `?team=<team id>` か、チーム切り替えが書く cookie で絞られる。

## Sub-features

- `tm-add`: チーム名を入れて `Add`。Limit は 2、Order は 0 で作られる
- `tm-edit`: 表のセルを押して名前・Order・Limit をその場で直す。Enter か blur で保存、Escape で取り消し
- `tm-delete`: 行のゴミ箱 → 確認ダイアログ `Delete Team` の `Delete`

## How to get to it (user POV)

- Settings → sidebar の `Teams`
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

## Gotchas

- ゴミ箱の button には accessible name が無い。row の中の最後の button を選ぶ (前の 3 つは名前・Order・Limit のセルの button)
- その場編集の input には accessible name が無い。row の中の `textbox` (名前) か `spinbutton` (Order、Limit) を選ぶ。セルの button は値が名前なので、`0` や `2` はページ全体では他と重なる。row の中で `exact: true` で選ぶ
- Limit は 1 以上の整数、名前は空にできない。不正な値はセルがサーバーの値に戻る
- チームを残すと Review Stacks の上限の点線と Repositories の絞り込みが変わる。journey の最後で削除する
