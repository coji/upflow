# Duration basis

組織の一般設定の「経過時間の数え方」(`Count elapsed time in`) で、PR の経過時間を営業日 (土日と日本の祝日を除く) か暦日で数えるかを決める。Review Stacks と人ごとの画面のブロックの色と凡例、PR のポップオーバーの経過、Throughput (Ongoing / Merged / Deployed) の期間、Inventory の経過日数の区分が、すべてこの設定に従う。既定は営業日。Analysis の Cycle Time・Review Bottleneck は batch が保存した暦日の値のままで、この設定には従わない (画面の説明に `Durations count calendar days` と出る)。

## Sub-features

- `basis-setting`: Settings > General の選択欄で営業日 / 暦日を切り替えて保存する
- `basis-workload`: Review Stacks と人ごとの画面の凡例が `Age (business days)` / `Age (calendar days)` になり、ブロックの色の区分もその数え方
- `basis-popover`: PR のポップオーバーに `open 1.0d (business days)` のような経過が出る
- `basis-throughput`: Throughput の各画面の注記がその数え方を言い、admin には設定へのリンクが出る。画面ごとの切り替えは無い
- `basis-inventory`: Inventory のグラフの説明に `Age is counted in ...` が出て、区分もその数え方

## How to get to it (user POV)

- sidebar の `Settings` → General の `Count elapsed time in` (日本語では `経過時間の数え方`) → `Update`
- Throughput の注記の `Change in organization settings` (admin のみ)

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- seed の組織の `organization_settings.duration_basis` が `business` (seed の状態)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/duration-basis.mjs`

- **既定。** `/techtalk/workload` に `Age (business days)`。先頭の PR ブロック (`techtalk/...`) の popover に `open … (business days)`。`/techtalk/throughput/ongoing` に `Durations count business days` と link `Change in organization settings`。
- **暦日にする。** Settings の combobox `Count elapsed time in` → option `Calendar days (weekends and holidays included)` → `Update`。`sql('tenant', 'select duration_basis from organization_settings')` が `calendar`。
- **ほかの画面。** workload の凡例が `Age (calendar days)`、popover が `(calendar days)`、Merged の注記が `Durations count calendar days`、Inventory に `Age is counted in calendar days.`。
- **元に戻す。** option `Business days (weekends and holidays excluded)` → `Update`。DB が `business`。
- **証拠。** `business-workload-popover`、`business-ongoing`、`settings-calendar`、`calendar-workload-popover`、`calendar-merged`、`calendar-inventory`、`before.json`、`after-calendar.json`、`after-restore.json`。

## Gotchas

- 営業日は日本の祝日で数える (組織のタイムゾーンの日付で判定)。週末をまたぐ PR は、暦日より短く出る
- 途中で失敗すると組織が `calendar` のまま残る。同じ run で流し直す前に stop して launch し直す
