// features/release-streams.md の journey。Repositories の一覧から Release streams を開き、
// 試し・不正な正規表現・名前の重複・編集・削除を画面と DB の両方で確かめる。
export default async ({ page, expect, capture, sql, record }) => {
  const streams = () =>
    sql(
      'tenant',
      "select s.name, s.detection_method, s.detection_key, s.path_filter, s.display_order from release_streams s join repositories r on r.id = s.repository_id where r.repo = 'frontend' order by s.display_order, s.name",
    )
  record('db-before', streams())

  // Repository list: streams column and the row action
  await page.goto('/techtalk/settings/repositories')
  const row = page.getByRole('row', { name: /techtalk\/frontend/ })
  await expect(row).toContainText('production')
  await capture('repo-list-before')
  await row.getByRole('button', { name: /^Actions for / }).click()
  await page.getByRole('menuitem', { name: 'Release streams' }).click()
  await expect(
    page.getByRole('heading', { name: 'Release streams' }).first(),
  ).toBeVisible()
  await capture('streams-page')

  // Add with preview
  await page.getByRole('button', { name: 'Add stream' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('web')
  await dialog.getByRole('combobox').selectOption('tags')
  await dialog.getByLabel('Tag pattern (regular expression)').fill('^web-v')
  await dialog.getByLabel('Path filter').fill('apps/web/**')
  await dialog.getByLabel('Display order').fill('1')
  await dialog.getByRole('button', { name: 'Preview' }).click()
  await expect(dialog.getByText('Tags have not been fetched')).toBeVisible()
  await capture('add-preview')
  // invalid regex is rejected
  await dialog.getByLabel('Tag pattern (regular expression)').fill('(')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('not a valid regular expression')).toBeVisible()
  await capture('add-invalid')
  await dialog.getByLabel('Tag pattern (regular expression)').fill('^web-v')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  const webRow = page
    .getByRole('row', { name: /web/ })
    .filter({ hasText: 'apps/web/**' })
  await expect(webRow).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'PRs in no stream' }),
  ).toHaveCount(0)
  await capture('added')
  await expect.poll(() => streams().length).toBe(2)
  record('db-after-add', streams())

  // Duplicate name error
  await page.getByRole('button', { name: 'Add stream' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('web')
  await page.getByRole('dialog').getByRole('combobox').selectOption('branch')
  await page.getByRole('dialog').getByLabel('Release branch').fill('main')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByRole('dialog').getByText('A stream named "web" already exists'),
  ).toBeVisible()
  await capture('duplicate')
  await page.keyboard.press('Escape')

  // Edit
  await webRow.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('frontend-web')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('row', { name: /frontend-web/ })).toBeVisible()
  await expect
    .poll(() => streams().map((s) => s.name))
    .toContain('frontend-web')
  record('db-after-edit', streams())

  // Repository list shows +1 more
  await page.goto('/techtalk/settings/repositories')
  await expect(
    page.getByRole('row', { name: /techtalk\/frontend/ }),
  ).toContainText('+1 more')
  await capture('repo-list-after-add')

  // Delete
  await page.goBack()
  const editedRow = page.getByRole('row', { name: /frontend-web/ })
  await editedRow.getByRole('button', { name: 'Delete' }).click()
  await capture('delete-confirm')
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await expect(page.getByRole('row', { name: /frontend-web/ })).toHaveCount(0)
  await expect.poll(() => streams().length).toBe(1)
  record('db-after-delete', streams())
  await capture('deleted')
}
