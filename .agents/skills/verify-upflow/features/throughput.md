# Throughput

Throughput は PR の流れを 3 つの表で見せる。Ongoing は今開いている PR とその経過時間、Merged と Deployed は週ごとの件数とマージ・デプロイまでの時間で、前後の週に送れる。

## Sub-features

- `tp-ongoing`: 開いている PR の表と、件数・経過時間の中央値 (`Median Age`)
- `tp-merged`: その週にマージされた PR の表と、件数・Time to Merge の中央値・目標達成率
- `tp-week-nav`: Merged と Deployed で、`Previous week` / `Next week` と週のボタンで期間を変える。URL に `from` と `to` が入る (片方だけでは今週に戻る)
- `tp-deployed`: その週にデプロイされた PR の表
- `tp-pr-link`: タイトルが GitHub の PR への link になっている

## How to get to it (user POV)

- sidebar の Throughput → `Ongoing` / `Merged` / `Deployed`
- breadcrumb の `Throughput`

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- PR Filters にフィルタが無い (あると件数が減る)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/throughput.mjs`

- **Ongoing を開く。** sidebar の link `Ongoing`。heading `Ongoing` (level 1) と、名前が `More actions` で終わる row が 8 行 (`#101`-`#108`) 出る。link `Implement SSO login flow` の href が `https://github.com/techtalk/backend/pull/102`。
- **Merged を開く。** sidebar の link `Merged`。heading `Merged` (level 1)。週の button の名前は `formatDateRange` の形で、英語は `MMM D – MMM D` (例 `Nov 30 – Dec 6`)、日本語は `M月D日 – M月D日`。
- **週を送る。** button `Previous week` を押す。週の button の文言が変わり、URL に `from=` と `to=` が入り、表の行が変わる。`Next week` で元の週に戻る。
- **Deployed を開く。** sidebar の link `Deployed`。heading `Deployed` (level 1)。
- **証拠。** `ongoing`、`merged-this-week`、`merged-previous-week`、`deployed`。

## Gotchas

- 件数の表示 (`8 Ongoing` など) は数字とラベルが別の要素なので `getByText('8 Ongoing')` では取れない。表の row を数える
- seed は launch 時刻からの相対日付なので、今週の Merged の件数は曜日によって 0 件になりうる。件数の一致ではなく、週送りで行が変わることを確かめる
- 前の週に送っても説明文は `merged this week` のまま
- 所要時間 (表の列、`Median Age`、`Median Time to Merge`、差分、`Goal < 2.0d` (Merged) / `Goal < 3.0d` (Deployed)) は大きさに合わせて `45m` / `5.0h` / `2.0d` と単位が変わる。値が無いときは `—`。日数の文字列に一致させる assert は書かない
- Deployed は seed のデプロイ日に依存する。seed は 7 日ごとにリリースした想定なので今週はふつう行があるが、前の週は空のことがある。空でも heading が出れば到達はできている
