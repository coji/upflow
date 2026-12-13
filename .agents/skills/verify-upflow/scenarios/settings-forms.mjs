// features/settings.md の journey。設定の各画面で、入力の誤り・重複・変更なしが
// 欄のそばの言葉で返り、保存できたものは DB に入ることを確かめる。
// 最後に自分で足したもの (チーム、スプレッドシートの設定) を消して seed の状態に戻す。
const SERVICE_ACCOUNT = 'upflow-verify@verify-project.iam.gserviceaccount.com'
const KEY_JSON = JSON.stringify({
  type: 'service_account',
  client_email: SERVICE_ACCOUNT,
  private_key:
    '-----BEGIN PRIVATE KEY-----\nverify-upflow-not-a-real-key\n-----END PRIVATE KEY-----\n',
})

const settingsNav = (page, name) =>
  page
    .getByRole('navigation', { name: /settings/i })
    .getByRole('link', { name, exact: true })

export default async ({ page, expect, capture, sql, record }) => {
  // ---- General: 変更なし、必須、タグの正規表現、タイムゾーンの検索、経過時間の数え方 ----
  const orgSettings = () =>
    sql(
      'tenant',
      'select release_detection_method, release_detection_key, timezone, duration_basis, updated_at from organization_settings',
    )
  const before = await orgSettings()
  record('general-before', before)

  await page.goto('/techtalk/settings')
  await expect(
    page.getByRole('heading', { level: 1, name: 'General' }),
  ).toBeVisible()
  await capture('general')

  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByText('Nothing changed. The values are the same as before.'),
  ).toBeVisible()
  await capture('general-no-changes')
  expect(await orgSettings()).toEqual(before)

  const name = page.getByRole('textbox', { name: 'Organization Name' })
  const originalName = await name.inputValue()
  await name.fill('')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Required', { exact: true })).toBeVisible()
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  await capture('general-name-required')
  await name.fill(originalName)

  await page.getByRole('combobox', { name: 'Release Detection Method' }).click()
  await page.getByRole('option', { name: 'Tags' }).click()
  await page
    .getByRole('textbox', { name: 'Release Detection Key' })
    .fill('^v(\\d+')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByText(
      'The tag pattern is not a valid regular expression (up to 200 characters)',
    ),
  ).toBeVisible()
  await capture('general-invalid-tag-pattern')
  record('general-after-invalid', await orgSettings())
  expect(await orgSettings()).toEqual(before)

  await page.goto('/techtalk/settings')
  await page.getByRole('combobox', { name: 'Timezone' }).click()
  await page
    .getByRole('combobox', { name: 'Search by city or region (e.g. Tokyo)' })
    .fill('Tokyo')
  await expect(page.getByRole('option', { name: 'Asia/Tokyo' })).toBeVisible()
  await capture('general-timezone-search-tokyo')
  await page
    .getByRole('combobox', { name: 'Search by city or region (e.g. Tokyo)' })
    .fill('New York')
  await expect(
    page.getByRole('option', { name: 'America/New_York' }),
  ).toBeVisible()
  // 1 回目の Escape は検索語を消し、2 回目で一覧が閉じる
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('option', { name: 'Africa/Abidjan' }),
  ).toBeHidden()

  // 経過時間の数え方 (#576) を暦日にして保存 → DB に入る。同じ値の再保存は変更なし。
  // 最後に営業日 (seed の既定) に戻す
  const basis = page.getByRole('combobox', { name: 'Count elapsed time in' })
  const saveBasis = async (option) => {
    await basis.click()
    await page.getByRole('option', { name: option }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Organization settings saved')).toBeVisible()
  }
  await saveBasis('Calendar days (weekends and holidays included)')
  await capture('general-duration-basis-calendar')
  const afterBasis = await orgSettings()
  record('general-after-duration-basis', afterBasis)
  expect(afterBasis.map((r) => r.duration_basis)).toEqual(['calendar'])
  await page.reload()
  await expect(basis).toHaveText(/Calendar days/)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByText('Nothing changed. The values are the same as before.'),
  ).toBeVisible()
  expect(await orgSettings()).toEqual(afterBasis)
  await page.reload()
  await saveBasis('Business days (weekends and holidays excluded)')
  expect((await orgSettings()).map((r) => r.duration_basis)).toEqual([
    'business',
  ])

  // ---- Integration: GitHub App をおすすめ、空のトークンは前のトークンのまま ----
  const token = () =>
    sql('shared', 'select method, private_token from integrations')
  const tokenBefore = await token()
  await settingsNav(page, 'Integration').click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Integration' }),
  ).toBeVisible()
  await expect(page.getByText('Recommended', { exact: true })).toBeVisible()
  await capture('integration')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Nothing changed', { exact: true })).toBeVisible()
  await capture('integration-empty-token')
  expect(await token()).toEqual(tokenBefore)

  // ---- Spreadsheet: 鍵の JSON から共有先のアドレスを出し、鍵は伏せる ----
  const exportSetting = () =>
    sql(
      'tenant',
      'select sheet_id, client_email, length(private_key) > 0 as has_key from export_settings',
    )
  await settingsNav(page, 'Spreadsheet').click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Spreadsheet' }),
  ).toBeVisible()
  await expect(
    page.getByText(
      'Once you enter a key, the address to share with appears here.',
    ),
  ).toBeVisible()
  await capture('export-empty')

  const key = page.getByLabel('Service account key (JSON)')
  await expect(key).toHaveAttribute('type', 'password')
  await key.fill('{"not": "a key"}')
  await key.blur()
  await expect(
    page.getByText('This is not a service account key (JSON).', {
      exact: false,
    }),
  ).toBeVisible()
  await capture('export-invalid-key')

  // シートの URL をそのまま貼ってよい。保存されるのは ID だけ
  await page
    .getByRole('textbox', { name: 'Sheet ID' })
    .fill('https://docs.google.com/spreadsheets/d/verify-sheet-id/edit#gid=0')
  await key.fill(KEY_JSON)
  await expect(page.getByText(SERVICE_ACCOUNT)).toBeVisible()
  await capture('export-key-entered')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Spreadsheet settings saved')).toBeVisible()
  await expect(page.getByText(SERVICE_ACCOUNT)).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Sheet ID' })).toHaveValue(
    'verify-sheet-id',
  )
  await capture('export-saved')
  const saved = await exportSetting()
  record('export-after-save', saved)
  expect(saved).toEqual([
    { sheet_id: 'verify-sheet-id', client_email: SERVICE_ACCOUNT, has_key: 1 },
  ])

  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByText('Nothing changed. The values are the same as before.'),
  ).toBeVisible()
  await capture('export-no-changes')

  // ---- Members: 外す確認に、外したらどうなるかを書く ----
  await settingsNav(page, 'Members').click()
  await page.getByRole('button', { name: 'Actions for Member User' }).click()
  await page.getByRole('menuitem', { name: /Remove/ }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Remove Member' })
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByText('They lose access to this organization right away.'),
  ).toBeVisible()
  await expect(
    dialog.getByText('Their pull request and review data stays.'),
  ).toBeVisible()
  await capture('members-remove-confirm')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  // ---- Teams: 同じ名前は欄のエラー ----
  await settingsNav(page, 'Teams').click()
  const teamName = page.getByRole('textbox', { name: 'Team name' })
  await teamName.fill('Verify Dup')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('row', { name: /Verify Dup/ })).toBeVisible()
  await teamName.fill('Verify Dup')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(
    page.getByText('A team named "Verify Dup" already exists'),
  ).toBeVisible()
  await expect(teamName).toHaveAttribute('aria-invalid', 'true')
  await capture('teams-duplicate')
  record(
    'teams-after-duplicate',
    await sql('tenant', "select name from teams where name = 'Verify Dup'"),
  )
  await page
    .getByRole('row', { name: /Verify Dup/ })
    .getByRole('button')
    .last()
    .click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await expect(page.getByRole('row', { name: /Verify Dup/ })).toBeHidden()

  // ---- Repository: owner / repo は読むだけ、PR 一覧は検索とページ送り ----
  const [frontend] = await sql(
    'tenant',
    "select id from repositories where repo = 'frontend'",
  )
  const repoBase = `/techtalk/settings/repositories/${frontend.id}`
  await page.goto(`${repoBase}/settings`)
  await expect(
    page.getByRole('heading', { level: 1, name: 'techtalk/frontend' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'GitHub repository' }),
  ).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await capture('repository-settings-read-only')

  await page.goto(repoBase)
  await expect(page.getByText(/pull requests total\./)).toBeVisible()
  await expect(page.getByText('Page 1 of 2')).toBeVisible()
  await capture('repository-pulls-page-1')
  await page.getByRole('button', { name: 'Go to next page' }).click()
  await expect(page.getByText('Page 2 of 2')).toBeVisible()
  await capture('repository-pulls-page-2')

  const search = page.getByRole('searchbox', { name: 'Search pull requests' })
  await search.fill('#101')
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(page).toHaveURL(/q=%23101/)
  const rows = page.getByRole('row')
  await expect(rows).toHaveCount(2) // header + #101
  await capture('repository-pulls-search-number')
  await search.fill('zzz-no-such-pr')
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(
    page.getByText('No pull requests match “zzz-no-such-pr”.'),
  ).toBeVisible()
  await capture('repository-pulls-search-none')
  await search.fill('#101')
  await page.getByRole('button', { name: 'Search' }).click()

  // ---- PR detail (super admin): 読める要約と元データの両方 ----
  await rows.nth(1).getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Dates' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cycle Time' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Raw data (super admins only)' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Compare with GitHub' }),
  ).toBeVisible()
  await capture('pull-detail-super-admin')

  // ---- /admin/create (組織の外なのでブラウザの言語 = 日本語): スラッグの重複 ----
  await page.goto('/admin/create')
  await page.getByRole('textbox', { name: '組織名' }).fill('Verify Duplicate')
  await page.getByRole('textbox', { name: '組織のスラッグ' }).fill('techtalk')
  await page.getByRole('button', { name: '作成' }).click()
  await expect(
    page.getByText('スラッグ「techtalk」はすでに使われています'),
  ).toBeVisible()
  await capture('admin-create-duplicate-slug')
  record(
    'organizations-after-duplicate',
    await sql('shared', 'select slug from organizations'),
  )

  // ---- 後片付け: スプレッドシートの設定を seed と同じ空に戻すことはできない
  // (画面に「消す」が無い) ので、run を捨てる前提で残す ----
}
