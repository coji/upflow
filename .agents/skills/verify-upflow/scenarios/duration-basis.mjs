// features/duration-basis.md の journey。組織の「経過時間の数え方」を変えると、
// Review Stacks の凡例・ポップオーバー・Throughput・Inventory が同じ数え方になる。
const basisSelect = (page) =>
  page.getByRole('combobox', { name: 'Count elapsed time in', exact: true })

const setBasis = async (page, expect, option) => {
  await page.goto('/techtalk/settings')
  await basisSelect(page).click()
  await page.getByRole('option', { name: option }).click()
  await page.getByRole('button', { name: 'Update' }).click()
  await expect(
    page.getByText('Organization updated successfully'),
  ).toBeVisible()
}

export default async ({ page, expect, capture, sql, record }) => {
  const basis = () =>
    sql('tenant', 'select duration_basis from organization_settings')
  record('before', await basis())

  // 既定は営業日
  await page.goto('/techtalk/workload')
  await expect(page.getByText('Age (business days)')).toBeVisible()
  await page
    .getByRole('button', { name: /^techtalk\// })
    .first()
    .click()
  await expect(page.getByText(/^open .+ \(business days\)$/)).toBeVisible()
  await capture('business-workload-popover')
  await page.keyboard.press('Escape')

  await page.goto('/techtalk/throughput/ongoing')
  await expect(
    page.getByText('Durations count business days', { exact: false }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Change in organization settings' }),
  ).toBeVisible()
  await capture('business-ongoing')

  // 暦日に変える
  await setBasis(page, expect, 'Calendar days (weekends and holidays included)')
  await capture('settings-calendar')
  record('after-calendar', await basis())

  await page.goto('/techtalk/workload')
  await expect(page.getByText('Age (calendar days)')).toBeVisible()
  await page
    .getByRole('button', { name: /^techtalk\// })
    .first()
    .click()
  await expect(page.getByText(/^open .+ \(calendar days\)$/)).toBeVisible()
  await capture('calendar-workload-popover')
  await page.keyboard.press('Escape')

  await page.goto('/techtalk/throughput/merged')
  await expect(
    page.getByText('Durations count calendar days', { exact: false }),
  ).toBeVisible()
  await capture('calendar-merged')

  await page.goto('/techtalk/analysis/inventory')
  await expect(page.getByText('Age is counted in calendar days.')).toBeVisible()
  await capture('calendar-inventory')

  // 元に戻す
  await setBasis(page, expect, 'Business days (weekends and holidays excluded)')
  record('after-restore', await basis())
}
