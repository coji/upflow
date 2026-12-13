// features/language.md の journey。組織設定の Language を日本語にすると、
// その組織の画面 (html lang、サイドバー、相対時刻) が日本語になり、英語に戻すと戻る。
// 組織に属さない /login はブラウザの Accept-Language (drive は ja-JP) に従う。
const languageSelect = (page, label) =>
  page.getByRole('combobox', { name: label, exact: true })

const mainNavLink = (page, navName, name) =>
  page.getByRole('navigation', { name: navName }).getByRole('link', { name })

export default async ({ page, context, expect, capture, sql, record }) => {
  const language = () =>
    sql('tenant', 'select language from organization_settings')

  await page.goto('/techtalk/workload')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible()
  await capture('before-en-workload')
  record('before', await language())

  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/techtalk\/settings$/)
  await languageSelect(page, 'Language').click()
  await page.getByRole('option', { name: '日本語' }).click()
  await capture('settings-ja-selected')
  await page.getByRole('button', { name: /save|update/i }).click()

  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(mainNavLink(page, 'メイン', '設定')).toBeVisible()
  await expect(page.getByText('言語', { exact: true })).toBeVisible()
  // sidebar のグループの見出しは日本語、画面の名前 (Review Stacks など) は英語のまま
  const mainNav = page.getByRole('navigation', { name: 'メイン' })
  await expect(mainNav.getByText('作業負荷', { exact: true })).toBeVisible()
  await expect(mainNav.getByText('分析', { exact: true })).toBeVisible()
  await expect(mainNavLink(page, 'メイン', 'Review Stacks')).toBeVisible()
  await capture('after-ja-settings')
  record('after-ja', await language())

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

  await page
    .getByRole('link', { name: /Alice Chen/ })
    .first()
    .click()
  await expect(page.getByText('今の負荷')).toBeVisible()
  await expect(page.getByText('今週', { exact: true })).toBeVisible()
  await capture('after-ja-member')

  await page.getByRole('link', { name: 'Merged' }).click()
  await expect(
    page.getByText('選んだ週にマージされた PR と、マージまでの時間です。'),
  ).toBeVisible()
  await expect(page.getByText('目標達成率')).toBeVisible()
  await expect(page.getByText('マージした PR', { exact: true })).toBeVisible()
  await expect(
    page.getByText('期間は営業日 (土日と祝日を除く) で数えています。'),
  ).toBeVisible()
  await page.getByRole('button', { name: '表示設定' }).click()
  await expect(
    page.getByRole('menuitemcheckbox', { name: '最初のコミット' }),
  ).toBeVisible()
  await capture('after-ja-merged-options')
  await page.keyboard.press('Escape')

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
  await expect(
    page.getByText('メンバーが PR サイズの判定を直した記録です。'),
  ).toBeVisible()
  await capture('after-ja-feedbacks')

  await page.goto('/techtalk/settings/members')
  await expect(
    page.getByText('組織のメンバーと役割を管理します。'),
  ).toBeVisible()
  await expect(page.getByText('1 ページの行数')).toBeVisible()
  await capture('after-ja-settings-members')
  await page.goto('/techtalk/settings/repositories')
  await expect(page.getByText(/^全 \d+ 件のリポジトリ$/)).toBeVisible()
  await capture('after-ja-settings-repositories')
  await page.goto('/techtalk/settings/teams')
  // 列見出しで見る。チームがあるとスマホ用のカード (非表示) にも同じ語が出る
  await expect(page.getByRole('columnheader', { name: '並び順' })).toBeVisible()
  await page.goto('/techtalk/settings/pr-filters')
  await expect(page.getByText('最終更新者')).toBeVisible()
  await page.goto('/techtalk/settings/data-management')
  await expect(page.getByText('ジョブの履歴')).toBeVisible()
  await capture('after-ja-settings-data')

  await page.goto('/techtalk/workload')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(mainNavLink(page, 'メイン', '設定')).toBeVisible()

  await mainNavLink(page, 'メイン', '設定').click()
  await languageSelect(page, '言語').click()
  await page.getByRole('option', { name: 'English' }).click()
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(mainNavLink(page, 'Main', 'Settings')).toBeVisible()
  await capture('back-to-en')
  record('after-en', await language())

  await page.goto('/admin')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('link', { name: '組織を作成' })).toBeVisible()
  await capture('admin-ja')

  await context.clearCookies()
  await page.goto('/login')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(
    page.getByRole('button', { name: 'GitHub でログイン' }),
  ).toBeVisible()
  await capture('login-ja')
}
