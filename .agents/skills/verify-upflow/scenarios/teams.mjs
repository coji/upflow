// features/teams.md の journey。Settings → Teams でチームを足し、その場編集で直し、
// 削除で行も DB からも消えることを確かめる。
export default async ({ page, expect, capture, sql, record }) => {
  const teamRows = () =>
    sql(
      'tenant',
      "select name, display_order, personal_limit from teams where name like 'Verify Platform%'",
    )
  expect(teamRows()).toEqual([])

  await page.goto('/techtalk/settings')
  await page.getByRole('link', { name: 'Teams' }).click()
  await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Team name' }).fill('Verify Platform')
  await page.getByRole('button', { name: 'Add' }).click()
  const row = page.getByRole('row', { name: /Verify Platform/ })
  await expect(row).toBeVisible()
  await capture('team-added')
  await expect.poll(() => teamRows().length).toBe(1)
  record('db-after-add', teamRows())
  expect(teamRows()).toEqual([
    { name: 'Verify Platform', display_order: 0, personal_limit: 2 },
  ])

  // その場編集: セルは「Edit <列名>: <値>」という名前の button。押すと列名を名前にした
  // input に変わり、Enter か blur で保存
  await row.getByRole('button', { name: 'Edit Limit: 2' }).click()
  await row.getByRole('spinbutton', { name: 'Limit' }).fill('3')
  await row.getByRole('spinbutton', { name: 'Limit' }).press('Enter')
  await expect(row.getByRole('button', { name: 'Edit Limit: 3' })).toBeVisible()
  await expect.poll(() => teamRows()[0]?.personal_limit).toBe(3)
  // Escape は取り消し
  await row.getByRole('button', { name: 'Edit Limit: 3' }).click()
  await row.getByRole('spinbutton', { name: 'Limit' }).fill('9')
  await row.getByRole('spinbutton', { name: 'Limit' }).press('Escape')
  await expect(row.getByRole('button', { name: 'Edit Limit: 3' })).toBeVisible()
  await row
    .getByRole('button', { name: 'Edit Team Name: Verify Platform' })
    .click()
  await row
    .getByRole('textbox', { name: 'Team Name' })
    .fill('Verify Platform 2')
  await row.getByRole('textbox', { name: 'Team Name' }).press('Enter')
  const renamed = page.getByRole('row', { name: /Verify Platform 2/ })
  await expect(renamed).toBeVisible()
  await expect.poll(() => teamRows()[0]?.name).toBe('Verify Platform 2')
  await capture('team-edited')
  record('db-after-edit', teamRows())
  expect(teamRows()).toEqual([
    { name: 'Verify Platform 2', display_order: 0, personal_limit: 3 },
  ])

  // チームがあると sidebar にチームの切り替えが出る
  await expect(
    page.getByRole('combobox').filter({ hasText: 'All Teams' }),
  ).toBeVisible()

  // リロードしても残る
  await page.reload()
  await expect(renamed).toBeVisible()

  await renamed.getByRole('button').last().click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete Team' })
  await expect(dialog).toBeVisible()
  await capture('delete-confirm')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(
    page.getByRole('cell', { name: 'No teams registered yet.' }),
  ).toBeVisible()
  await capture('team-deleted')
  record('db-after-delete', teamRows())
  expect(teamRows()).toEqual([])
}
