# Language

組織の言語 (Settings > General の `Language`) が画面の言語を決める。`日本語` にすると、その組織の画面 (`<html lang>`、sidebar、相対時刻など、日本語化が済んだ文言) が日本語になり、`English` に戻すと英語に戻る。組織に属さない画面 (`/login`、`/no-org`、`/admin`) はブラウザの `Accept-Language` に従う。日本語化は画面ごとに進めているので、まだ英語のままの文言がある。

## Sub-features

- `lang-org`: 組織の言語を切り替えると、その組織のすべての画面の言語が変わる
- `lang-public`: 組織に属さない画面はブラウザの言語に従う (`ja` 以外は英語)

## How to get to it (user POV)

- Settings → General の `Language` (日本語のときは `言語`) を選んで `Save` (日本語のときは `保存`)
- ログアウトして `/login` を開く

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- seed の組織の `organization_settings.language` が `en` (seed の状態)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/language.mjs`

- **前提。** `/techtalk/workload` の `html[lang]` が `en`、sidebar (navigation `Main`) に link `Settings`。
- **日本語にする。** sidebar の `Settings` → combobox `Language` → option `日本語` → button `Save`。`html[lang]` が `ja`、sidebar (navigation `メイン`) に link `設定`、グループの見出し `作業負荷` と `分析`、label `言語` が出る。画面の名前 (`Review Stacks`、`Throughput`、`Cycle Time` など) は英語のまま (理由は `docs/guides/i18n.md` の「英語のまま残す語と、その理由」)。`sql('tenant', 'select language from organization_settings')` が `ja`。
- **別の画面。** sidebar の `Review Stacks` → 先頭の PR ブロック (`techtalk/...`) を押すと、popover の相対時刻が `3日前` のように日本語。reload (SSR) しても `ja`。
- **ほかの画面。** メンバーの drill-down、Throughput の Merged (件数のラベル `マージした PR`) と表示設定のメニュー、Analysis の 4 画面、Settings の Members / Repositories / Teams / PR Filters / Data Management の見出しや説明が日本語。
- **英語に戻す。** `設定` → `言語` の combobox → `English` → `保存`。`html[lang]` が `en`、DB が `en`。
- **組織の外。** cookie を消して `/login`。drive の Chromium は `ja-JP` なので `html[lang]` が `ja`、button `GitHub でログイン`。`/admin` も同じく日本語で、link `組織を作成` が出る。`/no-org` は drive しない (seed の admin は組織に属している)。
- **証拠。** `before-en-workload`、`settings-ja-selected`、`after-ja-settings`、`after-ja-workload`、`after-ja-member`、`after-ja-merged-options`、`after-ja-cycle-time`、`after-ja-reviews`、`after-ja-inventory`、`after-ja-feedbacks`、`after-ja-settings-members`、`after-ja-settings-repositories`、`after-ja-settings-data`、`back-to-en`、`admin-ja`、`login-ja`、`before.json`、`after-ja.json`、`after-en.json`。

## Gotchas

- breadcrumb と設定画面の左の nav にも `Settings` の link が出る。sidebar の link は navigation `Main` (日本語では `メイン`) の中から取る
- 途中で失敗すると組織が `ja` のまま残る。同じ run で流し直す前に stop して launch し直す
- 保存直後のトーストは、保存する前の言語で出る (英語 → 日本語に変えたときは英語の `Organization settings saved`、日本語 → 英語では `組織の設定を保存しました`)。トーストの言語で切り替えの成否を判断しない
