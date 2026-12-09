# Language

組織の言語 (Settings > General の `Language`) が画面の言語を決める。`日本語` にすると、その組織の画面 (`<html lang>`、sidebar、相対時刻など、日本語化が済んだ文言) が日本語になり、`English` に戻すと英語に戻る。組織に属さない画面 (`/login`、`/no-org`) はブラウザの `Accept-Language` に従う。日本語化は画面ごとに進めているので、まだ英語のままの文言がある。

## Sub-features

- `lang-org`: 組織の言語を切り替えると、その組織のすべての画面の言語が変わる
- `lang-public`: 組織に属さない画面はブラウザの言語に従う (`ja` 以外は英語)

## How to get to it (user POV)

- Settings → General の `Language` (日本語のときは `言語`) を選んで `Update`
- ログアウトして `/login` を開く

## Driving it with upflow-verify

Preconditions:

- doctor がすべて OK
- seed の組織の `organization_settings.language` が `en` (seed の状態)

シナリオ: `upflow-verify drive <RUN_ID> .claude/skills/verify-upflow/scenarios/language.mjs`

- **前提。** `/techtalk/workload` の `html[lang]` が `en`、sidebar に link `Settings`。
- **日本語にする。** sidebar の `Settings` → `Language` の fieldset の combobox → option `日本語` → button `Update`。`html[lang]` が `ja`、sidebar に link `設定`、label `言語` が出る。`sql('tenant', 'select language from organization_settings')` が `ja`。
- **別の画面。** sidebar の `Review Stacks` → 先頭の PR ブロック (`techtalk/...`) を押すと、popover の相対時刻が `3日前` のように日本語。reload (SSR) しても `ja`。
- **英語に戻す。** `設定` → `言語` の combobox → `English` → `Update`。`html[lang]` が `en`、DB が `en`。
- **組織の外。** cookie を消して `/login`。drive の Chromium は `ja-JP` なので `html[lang]` が `ja`、button `GitHub でログイン`。
- **証拠。** `before-en-workload`、`settings-ja-selected`、`after-ja-settings`、`after-ja-workload`、`back-to-en`、`login-ja`、`before.json`、`after-ja.json`、`after-en.json`。

## Gotchas

- `Language` の Select は label と紐付いていないので accessible name で探せない。label を含む `fieldset` の中の combobox を使う
- breadcrumb にも `Settings` (disabled の link) が出るので、sidebar の link は `.first()` で取る
- 途中で失敗すると組織が `ja` のまま残る。同じ run で流し直す前に stop して launch し直す
- 保存直後のトーストなど、まだ日本語化していない文言は英語のまま
