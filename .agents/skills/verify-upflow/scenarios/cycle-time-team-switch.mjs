// features/analysis.md の an-cycle-team。Cycle Time を開いたまま sidebar の
// チーム切り替えを変えると、中身がそのチームの PR に入れ替わることを確かめる。
// 切り替えは cookie を書いて URL を変えずに再読み込みするので、URL だけ見て
// 再読み込みを省くと前のチームの数字が残る。
export default async ({ page, expect, capture, sql, record }) => {
  const teamRows = () =>
    sql('tenant', "select id, name from teams where name = 'Verify Empty'")
  expect(teamRows()).toEqual([])

  // メンバーも repository も無いチーム: 選ぶと PR は 0 件になる
  await page.goto('/techtalk/settings')
  await page.getByRole('link', { name: 'Teams' }).click()
  await page
    .getByRole('textbox', { name: 'Enter team name' })
    .fill('Verify Empty')
  await page.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('row', { name: /Verify Empty/ })).toBeVisible()
  await expect.poll(() => teamRows().length).toBe(1)
  record('db-team', teamRows())

  await page.goto('/techtalk')
  await page.getByRole('link', { name: 'Cycle Time' }).click()
  await expect(
    page.getByRole('heading', { name: 'Cycle Time', level: 1 }),
  ).toBeVisible()
  const aliceRow = page.getByRole('row', { name: /^\S+ Alice Chen \d/ })
  await expect(aliceRow).toBeVisible()
  await capture('all-teams')
  const urlBefore = page.url()

  const switcher = page.getByRole('combobox').filter({ hasText: 'All Teams' })
  await switcher.click()
  await page.getByRole('option', { name: 'Verify Empty' }).click()
  await expect(
    page.getByRole('combobox').filter({ hasText: 'Verify Empty' }),
  ).toBeVisible()
  // URL は変わらない (cookie で切り替える)
  expect(page.url()).toBe(urlBefore)
  await expect(aliceRow).toHaveCount(0)
  await capture('empty-team')

  await page.getByRole('combobox').filter({ hasText: 'Verify Empty' }).click()
  await page.getByRole('option', { name: 'All Teams' }).click()
  await expect(aliceRow).toBeVisible()
  await capture('back-to-all-teams')

  // 後片付け: 作ったチームを消して、次の journey (teams.mjs など) の前提に戻す
  await page.goto('/techtalk/settings/teams')
  const teamRow = page.getByRole('row', { name: /Verify Empty/ })
  await teamRow.getByRole('button').last().click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete Team' })
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(teamRow).toHaveCount(0)
  await expect.poll(() => teamRows()).toEqual([])
}
