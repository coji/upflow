// features/release-streams.md の rs-dashboard。流れが 1 つなら絞り込みは出ず、設定画面で 2 つ目を足すと
// Cycle Time (repository を選んだとき) と Deployed に「Release stream」の選択が出て、URL の stream で絞られる。
export default async ({ page, expect, capture, sql }) => {
  const repoId = sql(
    'tenant',
    "select id from repositories where repo = 'frontend'",
  )[0].id
  // Cycle Time with the repository selected: one stream → no stream select
  await page.goto(
    `/techtalk/analysis/cycle-time?repository=${repoId}&basis=release`,
  )
  await expect(
    page.getByRole('heading', { name: 'Cycle Time', level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Release stream' }),
  ).toHaveCount(0)
  await capture('cycle-time-single-stream')
  await page.goto('/techtalk/throughput/deployed')
  await expect(
    page.getByRole('combobox', { name: 'Release stream' }),
  ).toHaveCount(0)

  // Add a second stream through the settings page
  await page.goto(`/techtalk/settings/repositories/${repoId}/streams`)
  await page.getByRole('button', { name: 'Add stream' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('mobile')
  await dialog.getByRole('combobox').selectOption('branch')
  await dialog.getByLabel('Release branch').fill('release/mobile')
  await dialog.getByLabel('Path filter').fill('apps/mobile/**')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  // Cycle Time: the stream select appears and filters
  await page.goto(
    `/techtalk/analysis/cycle-time?repository=${repoId}&basis=release`,
  )
  const select = page.getByRole('combobox', { name: 'Release stream' })
  await expect(select).toBeVisible()
  await capture('cycle-time-before-stream')
  await select.click()
  await page.getByRole('option', { name: 'mobile' }).click()
  await expect(page).toHaveURL(/stream=/)
  await expect(
    page.getByText('Release stream', { exact: true }).first(),
  ).toBeVisible()
  await capture('cycle-time-stream-selected')
  // changing the repository clears the stream
  await page.goto(`/techtalk/analysis/cycle-time?basis=release`)
  await expect(
    page.getByRole('combobox', { name: 'Release stream' }),
  ).toHaveCount(0)

  // Deployed: the select lists streams of multi-stream repositories
  await page.goto('/techtalk/throughput/deployed')
  const dsel = page.getByRole('combobox', { name: 'Release stream' })
  await expect(dsel).toBeVisible()
  await dsel.click()
  await expect(
    page.getByRole('option', { name: 'techtalk/frontend · default' }),
  ).toBeVisible()
  await page.getByRole('option', { name: 'techtalk/frontend · mobile' }).click()
  await expect(page).toHaveURL(/stream=/)
  await capture('deployed-stream-selected')
}
