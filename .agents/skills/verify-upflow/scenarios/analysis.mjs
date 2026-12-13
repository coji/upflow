// features/analysis.md の journey。Analysis の 4 画面が seed データで描画され、
// Cycle Time の集計・期間・repository の切り替えと、クリックでの絞り込み・
// マージ基準とリリース基準の切り替えが URL と表示に効くことを確かめる。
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
  await expect(page.getByText(/^1 month of PR cycle time/)).toBeVisible()
  await page
    .getByRole('combobox')
    .filter({ hasText: 'All repositories' })
    .click()
  await page.getByRole('option', { name: 'techtalk/frontend' }).click()
  await expect(page).toHaveURL(/repository=/)
  await expect(
    page.getByRole('combobox').filter({ hasText: 'techtalk/frontend' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'Remove repository filter: techtalk/frontend',
    }),
  ).toBeVisible()
  await capture('cycle-time-1-month-frontend')

  // 作成者を押すと全パネルが絞られ、上に chip が出る
  await page.goto('/techtalk/analysis/cycle-time')
  await expect(page.getByText(/^3 months of PR cycle time/)).toBeVisible()
  const authorRow = page.getByRole('row', { name: /^\S+ Alice Chen \d/ })
  await authorRow.getByRole('button').click()
  await expect(page).toHaveURL(/author=/)
  const authorChip = page.getByRole('button', {
    name: 'Remove author filter: Alice Chen',
  })
  await expect(authorChip).toBeVisible()
  await expect(page.getByText(/^\d+ of \d+ PRs$/)).toBeVisible()
  await expect(authorRow.getByRole('button')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await capture('cycle-time-author-filter')

  // グラフの週を押すと週でも絞られる。recharts はホバーしてから押さないと週が決まらない
  const chart = await page.locator('.recharts-wrapper').first().boundingBox()
  const x = chart.x + chart.width * 0.3
  const y = chart.y + chart.height * 0.5
  await page.mouse.move(x - 10, y)
  await page.mouse.move(x, y, { steps: 5 })
  await page.mouse.click(x, y)
  await expect(page).toHaveURL(/week=\d{4}-\d{2}-\d{2}/)
  const weekChip = page.getByRole('button', {
    name: /^Remove week merged filter: /,
  })
  await expect(weekChip).toBeVisible()
  await weekChip.click()
  await expect(page).not.toHaveURL(/week=/)

  // リリース基準に切り替えると By Release の表と Deploy が出る。作成者の絞り込みは残る
  await page.getByRole('radio', { name: 'Until release' }).click()
  await expect(page).toHaveURL(/basis=release/)
  await expect(
    page.getByText(/^3 months of PR cycle time \(first commit → release\)/),
  ).toBeVisible()
  await expect(page.getByText('By Release')).toBeVisible()
  await expect(authorChip).toBeVisible()
  await page
    .getByRole('row', { name: /^\d{4}-\d{2}-\d{2} / })
    .first()
    .getByRole('button')
    .click()
  await expect(page).toHaveURL(/release=\d{4}-\d{2}-\d{2}/)
  await expect(
    page.getByRole('button', { name: /^Remove release filter: / }),
  ).toBeVisible()
  await expect(
    page.getByText('No comparison while a week or release is selected').first(),
  ).toBeVisible()
  await capture('cycle-time-release-filtered')
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(page).not.toHaveURL(/author=|release=/)
  await expect(
    page.getByText(/^Click a week, release date, author, or repository/),
  ).toBeVisible()

  // 旧 Releases の URL はリリース基準の Cycle Time に転送する
  await page.goto('/techtalk/analysis/releases?period=1')
  await expect(page).toHaveURL(/\/analysis\/cycle-time\?.*basis=release/)
  await expect(page).toHaveURL(/period=1/)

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
    page.getByRole('heading', { name: 'Inventory', exact: true, level: 1 }),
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
    page.getByText('Corrections team members made to PR size classifications.'),
  ).toBeVisible()
  await expect(
    page.getByRole('cell', { name: 'No feedbacks found.' }),
  ).toBeVisible()
  await expect(page.getByText('0 feedbacks total.')).toBeVisible()
  await capture('feedbacks')
}
