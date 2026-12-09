// features/language.md の journey。組織設定の Language を日本語にすると、
// その組織の画面 (html lang、サイドバー、相対時刻) が日本語になり、英語に戻すと戻る。
// 組織に属さない /login はブラウザの Accept-Language (drive は ja-JP) に従う。
const languageSelect = (page, label) =>
  page
    .locator('fieldset')
    .filter({ has: page.getByText(label, { exact: true }) })
    .getByRole('combobox')

export default async ({ page, context, expect, capture, sql, record }) => {
  const language = () =>
    sql('tenant', 'select language from organization_settings')

  // 前提: seed の組織は en
  await page.goto('/techtalk/workload')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible()
  await capture('before-en-workload')
  record('before', await language())

  // 一般設定で 日本語 を選んで保存する。Language の Select は label と紐付いていないので、label を含む fieldset から探す
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/techtalk\/settings$/)
  await languageSelect(page, 'Language').click()
  await page.getByRole('option', { name: '日本語' }).click()
  await capture('settings-ja-selected')
  await page.getByRole('button', { name: /save|update/i }).click()

  // 保存後: 同じ画面のラベルとサイドバーが日本語に変わる
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('link', { name: '設定' })).toBeVisible()
  await expect(page.getByText('言語', { exact: true })).toBeVisible()
  await capture('after-ja-settings')
  record('after-ja', await language())

  // 別の画面: Review Stacks も日本語。PR ブロックの popover の相対時刻 (fromNow) が日本語になる
  await page.getByRole('link', { name: 'Review Stacks' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await page
    .getByRole('button', { name: /^techtalk\// })
    .first()
    .click()
  await expect(page.getByText(/前/).first()).toBeVisible()
  await capture('after-ja-workload')

  await expect(page.getByText('作成した PR (オープン)')).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^非表示の PR はありません/ }),
  ).toBeVisible()

  // メンバーの drill-down
  await page
    .getByRole('link', { name: /Alice Chen/ })
    .first()
    .click()
  await expect(page.getByText('今の負荷')).toBeVisible()
  await expect(page.getByText('今週', { exact: true })).toBeVisible()
  await capture('after-ja-member')

  // Throughput: 説明文、統計、列の表示設定
  await page.getByRole('link', { name: 'Merged' }).click()
  await expect(
    page.getByText('今週マージされた PR とサイクルタイムです。'),
  ).toBeVisible()
  await expect(page.getByText('目標達成率')).toBeVisible()
  await page.getByRole('button', { name: '表示設定' }).click()
  await expect(
    page.getByRole('menuitemcheckbox', { name: '営業日だけで数える' }),
  ).toBeVisible()
  await expect(
    page.getByRole('menuitemcheckbox', { name: '最初のコミット' }),
  ).toBeVisible()
  await capture('after-ja-merged-options')
  await page.keyboard.press('Escape')

  // Analysis: 各画面の見出しと期間の選択肢
  await page.goto('/techtalk/analysis/cycle-time')
  await expect(page.getByText('週ごとの Cycle Time')).toBeVisible()
  await expect(page.getByText('作成者別')).toBeVisible()
  await capture('after-ja-cycle-time')
  await page.goto('/techtalk/analysis/reviews')
  await expect(page.getByText('レビュー待ちの推移')).toBeVisible()
  await capture('after-ja-reviews')
  await page.goto('/techtalk/analysis/inventory')
  await expect(page.getByText('オープンな PR の在庫')).toBeVisible()
  await capture('after-ja-inventory')
  await page.goto('/techtalk/analysis/feedbacks')
  await expect(page.getByText('メンバーによる PR サイズの修正')).toBeVisible()
  await capture('after-ja-feedbacks')

  await page.goto('/techtalk/workload')

  // 直接開いても (SSR) 日本語
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('link', { name: '設定' })).toBeVisible()

  // 英語に戻す
  await page.getByRole('link', { name: '設定' }).click()
  await languageSelect(page, '言語').click()
  await page.getByRole('option', { name: 'English' }).click()
  await page.getByRole('button', { name: /save|update/i }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  // breadcrumb にも "Settings" があるので sidebar の 1 つ目を見る
  await expect(
    page.getByRole('link', { name: 'Settings' }).first(),
  ).toBeVisible()
  await capture('back-to-en')
  record('after-en', await language())

  // 組織の外: ログアウトした状態の /login は Accept-Language (ja-JP) に従う
  await context.clearCookies()
  await page.goto('/login')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(
    page.getByRole('button', { name: 'GitHub でログイン' }),
  ).toBeVisible()
  await capture('login-ja')
}
