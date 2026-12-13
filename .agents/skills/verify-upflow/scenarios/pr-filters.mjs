// features/pr-filters.md の journey。PR Filters に title パターンを足すと、
// Review Stacks、Throughput、Analysis の Inventory から該当 PR が消え、無効化・削除で戻ることを確かめる。
const SSO_PR = 'techtalk/backend#102 (In review)'

export default async ({ page, expect, capture, sql, record }) => {
  const filtersFor = () =>
    sql(
      'tenant',
      "select target, pattern, is_enabled from pr_title_filters where pattern = 'SSO login'",
    )

  // 前提: seed にフィルタは無く、#102 は Review Stacks に出ている
  await page.goto('/techtalk/workload')
  await expect(
    page.getByRole('heading', { name: 'Review Stacks', level: 1 }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: SSO_PR }).first()).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'No PRs hidden. Choose which PRs to hide',
    }),
  ).toBeVisible()
  await capture('before-review-stacks')

  // 入口: hidden メニューの Manage filters… から PR Filters に来る (admin のみ)
  await page
    .getByRole('button', { name: 'No PRs hidden. Choose which PRs to hide' })
    .click()
  await page.getByRole('menuitem', { name: 'Manage filters…' }).click()
  await expect(page).toHaveURL(/\/techtalk\/settings\/pr-filters$/)
  await expect(page.getByRole('heading', { name: 'PR Filters' })).toBeVisible()
  await expect(
    page.getByRole('cell', { name: 'No filters yet.' }),
  ).toBeVisible()

  // 追加: Title に "SSO login" を足す。2 文字未満では Add が押せない
  await page
    .getByRole('combobox', { name: 'Match against' })
    .selectOption('title')
  const pattern = page.getByRole('textbox', { name: 'Pattern' })
  await pattern.fill('S')
  await expect(page.getByRole('button', { name: 'Add' })).toBeDisabled()
  await pattern.fill('SSO login')
  await page.getByRole('button', { name: 'Add' }).click()
  const row = page.getByRole('row', { name: /SSO login/ })
  await expect(row).toBeVisible()
  await expect(row.getByRole('switch')).toBeChecked()
  await capture('filter-added')
  const added = filtersFor()
  record('db-after-add', added)
  expect(added).toEqual([
    { target: 'title', pattern: 'SSO login', is_enabled: 1 },
  ])

  // 効果: Review Stacks から #102 が消え、隠した件数が出る
  await page.goto('/techtalk/workload')
  await expect(page.getByRole('button', { name: SSO_PR })).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: '1 PR hidden. Choose which PRs to hide' }),
  ).toBeVisible()
  await capture('review-stacks-filtered')

  // 効果: Throughput → Ongoing からも消える
  await page.goto('/techtalk/throughput/ongoing')
  await expect(
    page.getByRole('heading', { name: 'Ongoing', level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Implement SSO login flow' }),
  ).toHaveCount(0)
  await capture('ongoing-filtered')

  // 効果: Analysis でも隠した件数が出る
  await page.goto('/techtalk/analysis/inventory')
  await expect(
    page.getByRole('heading', { name: 'Inventory', exact: true, level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: '1 PR hidden. Choose which PRs to hide' }),
  ).toBeVisible()
  await capture('inventory-filtered')

  // 無効化: Enabled の switch を切ると #102 が戻る
  await page.goto('/techtalk/settings/pr-filters')
  await page
    .getByRole('row', { name: /SSO login/ })
    .getByRole('switch')
    .click()
  await expect(
    page.getByRole('row', { name: /SSO login/ }).getByRole('switch'),
  ).not.toBeChecked()
  await expect.poll(() => filtersFor()[0]?.is_enabled).toBe(0)
  await page.goto('/techtalk/workload')
  await expect(page.getByRole('button', { name: SSO_PR }).first()).toBeVisible()
  await capture('review-stacks-after-disable')

  // 重複: 同じパターンをもう一度足すと、パターンの欄の下にエラーが出る (行は増えない)
  await page.goto('/techtalk/settings/pr-filters')
  await pattern.fill('sso LOGIN')
  await page.getByRole('button', { name: 'Add' }).click()
  await expect(
    page.getByText('This pattern is already registered for this target.'),
  ).toBeVisible()
  await expect(pattern).toHaveAttribute('aria-invalid', 'true')
  await capture('duplicate')
  expect(filtersFor()).toHaveLength(1)

  // 削除: 行のゴミ箱ですぐ消え、toast の Undo で無効のまま戻る。もう一度消して片付ける
  const deleteRow = () =>
    page
      .getByRole('row', { name: /SSO login/ })
      .getByRole('button', { name: /Delete filter/ })
      .click()
  await deleteRow()
  await expect(
    page.getByRole('cell', { name: 'No filters yet.' }),
  ).toBeVisible()
  const undo = page.getByRole('button', { name: 'Undo' })
  await expect(undo).toBeVisible()
  // 重複の相手が消えたので、さっきの重複のエラーはもう出ない
  await expect(
    page.getByText('This pattern is already registered for this target.'),
  ).toBeHidden()
  await capture('filter-deleted-undo-toast')
  expect(filtersFor()).toEqual([])
  await undo.click()
  await expect(
    page.getByRole('row', { name: /SSO login/ }).getByRole('switch'),
  ).not.toBeChecked()
  await capture('filter-restored')
  record('db-after-undo', filtersFor())
  expect(filtersFor()).toEqual([
    { target: 'title', pattern: 'SSO login', is_enabled: 0 },
  ])

  await deleteRow()
  await expect(
    page.getByRole('cell', { name: 'No filters yet.' }),
  ).toBeVisible()
  record('db-after-delete', filtersFor())
  expect(filtersFor()).toEqual([])
}
