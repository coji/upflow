// features/analysis.md の journey。Analysis の 4 画面が seed データで描画され、
// Cycle Time の集計・期間・repository の切り替えが URL と表示に効くことを確かめる。
export default async ({ page, expect, capture }) => {
  await page.goto('/techtalk/workload')

  await page.getByRole('link', { name: 'Cycle Time' }).click()
  await expect(page).toHaveURL(/\/analysis\/cycle-time/)
  await expect(
    page.getByRole('heading', { name: 'Cycle Time', level: 1 }),
  ).toBeVisible()
  await expect(page.getByText('Weekly Cycle Time Trend')).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'Cycle time stage composition' }),
  ).toBeVisible()
  await expect(
    // 作者の表の行。頭は avatar (alt の login か、画像が読めないときの頭 2 文字)
    page.getByRole('row', { name: /^\S+ Alice Chen \d/ }),
  ).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Median' })).toBeChecked()
  await capture('cycle-time-3-months')
  await page.getByRole('radio', { name: 'Average' }).click()
  await expect(page).toHaveURL(/metric=average/)
  await expect(page.getByRole('radio', { name: 'Average' })).toBeChecked()
  await capture('cycle-time-average')

  // 期間と repository の combobox には名前が無い。表示中の値で選ぶ
  await page.getByRole('combobox').filter({ hasText: '3 months' }).click()
  await page.getByRole('option', { name: '1 month' }).click()
  await expect(page).toHaveURL(/period=1/)
  await expect(page.getByText(/^1 month trend of PR cycle time/)).toBeVisible()
  await page
    .getByRole('combobox')
    .filter({ hasText: 'All repositories' })
    .click()
  await page.getByRole('option', { name: 'techtalk/frontend' }).click()
  await expect(page).toHaveURL(/repository=/)
  await expect(
    page.getByRole('combobox').filter({ hasText: 'techtalk/frontend' }),
  ).toBeVisible()
  await capture('cycle-time-1-month-frontend')

  await page.getByRole('link', { name: 'Review Bottleneck' }).click()
  await expect(page).toHaveURL(/\/analysis\/reviews/)
  await expect(
    page.getByRole('heading', { name: 'Review Bottleneck', level: 1 }),
  ).toBeVisible()
  await expect(page.getByText('Review Queue Trend')).toBeVisible()
  await expect(page.getByText('WIP Count vs Review Time')).toBeVisible()
  await expect(
    page.getByText('PR Size Distribution & Review Time'),
  ).toBeVisible()
  await capture('review-bottleneck')
  await page.getByRole('combobox').filter({ hasText: '3 months' }).click()
  await page.getByRole('option', { name: 'All time' }).click()
  await expect(page).toHaveURL(/period=all/)
  await capture('review-bottleneck-all-time')

  await page.getByRole('link', { name: 'Inventory' }).click()
  await expect(page).toHaveURL(/\/analysis\/inventory/)
  await expect(
    page.getByRole('heading', { name: 'Open PR Inventory', level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole('combobox').filter({ hasText: '6 months' }),
  ).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Exclude bots' })).toBeChecked()
  await page.getByRole('switch', { name: 'Unreviewed only' }).click()
  await expect(page).toHaveURL(/unreviewedOnly=1/)
  await capture('inventory')

  await page.getByRole('link', { name: 'Feedbacks' }).click()
  await expect(page).toHaveURL(/\/analysis\/feedbacks/)
  await expect(
    page.getByRole('heading', { name: 'Feedbacks', level: 1 }),
  ).toBeVisible()
  // seed に PR サイズの訂正は無いので空の状態
  await expect(
    page.getByText('PR size corrections by team members'),
  ).toBeVisible()
  await expect(
    page.getByRole('cell', { name: 'No feedbacks found.' }),
  ).toBeVisible()
  await expect(page.getByText('0 feedback(s) total.')).toBeVisible()
  await capture('feedbacks')
}
