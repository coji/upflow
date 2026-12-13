// features/review-stacks.md の「チームの人とチーム外のレビュアー」journey。日本語の画面で
// 2 つのチームに人を入れ、片方のチームで Review Stacks を開く。チームの人は他チームの PR
// を含む全部のレビュー依頼が出て印が付き、チーム外の人はこのチームの PR だけと
// 「+N 件 (他チーム)」が出ることを確かめる。
// SHOTS_DIR を渡すと、説明用の screenshot を deviceScaleFactor 2 で別に残す。
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const WEB = 'Verify Web'
const PLATFORM = 'Verify Platform'

const languageSelect = (page, label) =>
  page.getByRole('combobox', { name: label, exact: true })

async function setLanguage(page, expect, { label, option, lang }) {
  await page.goto('/techtalk/settings')
  await languageSelect(page, label).click()
  await page.getByRole('option', { name: option }).click()
  await page.getByRole('button', { name: /save|update|更新/i }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
}

export default async ({
  page,
  context,
  baseURL,
  expect,
  capture,
  sql,
  record,
}) => {
  expect(sql('tenant', 'select * from teams')).toEqual([])
  await setLanguage(page, expect, {
    label: 'Language',
    option: '日本語',
    lang: 'ja',
  })

  await page.goto('/techtalk/settings/teams')
  // 行はチーム名のその場編集の button (「チーム名を編集: <名前>」) で見分ける
  const teamRow = (name) =>
    page.getByRole('row').filter({
      has: page.getByRole('button', {
        name: `チーム名を編集: ${name}`,
        exact: true,
      }),
    })
  for (const name of [WEB, PLATFORM]) {
    await page.getByRole('textbox', { name: 'チーム名' }).fill(name)
    await page.getByRole('button', { name: '追加', exact: true }).click()
    await expect(
      teamRow(name).getByRole('button', { name: '0 人' }),
    ).toBeVisible()
  }
  const addMembers = async (team, members) => {
    await teamRow(team).getByRole('button', { name: '0 人' }).click()
    const sheet = page.getByRole('dialog', { name: `${team} のメンバー` })
    await expect(sheet).toBeVisible()
    for (const { search, option, role } of members) {
      await sheet.getByRole('combobox', { name: 'GitHub ユーザー' }).click()
      await page.getByPlaceholder('名前かログイン名で検索').fill(search)
      await page.getByRole('option', { name: option }).click()
      await sheet.getByRole('combobox', { name: '役割', exact: true }).click()
      await page.getByRole('option', { name: role, exact: true }).click()
      await sheet.getByRole('button', { name: '追加', exact: true }).click()
      await expect(sheet.getByRole('row', { name: option })).toBeVisible()
    }
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  }
  await addMembers(WEB, [
    { search: 'alice', option: /Alice Chen/, role: 'リーダー' },
    { search: 'charlie', option: /Charlie/, role: 'メンバー' },
    { search: 'diana', option: /Diana/, role: 'オブザーバー' },
  ])
  await addMembers(PLATFORM, [
    { search: 'bob', option: /Bob Smith/, role: 'メンバー' },
    { search: 'evan', option: /Evan/, role: 'メンバー' },
  ])
  const memberships = sql(
    'tenant',
    `select t.name as team, tm.login, tm.role, tm.effective_to
       from team_memberships tm join teams t on t.id = tm.team_id
      order by t.name, tm.login`,
  )
  record('db-memberships', memberships)
  expect(memberships.map((r) => [r.team, r.login, r.role])).toEqual([
    [PLATFORM, 'bob', 'member'],
    [PLATFORM, 'evan', 'member'],
    [WEB, 'alice', 'leader'],
    [WEB, 'charlie', 'member'],
    [WEB, 'diana', 'observer'],
  ])

  const [{ id: webId }] = sql('tenant', 'select id from teams where name = ?', [
    WEB,
  ])
  await page.goto(`/techtalk/workload?team=${webId}`)
  await expect(page.getByText('作成した PR (オープン)')).toBeVisible()

  for (const pr of ['frontend#101', 'backend#106', 'backend#108']) {
    await expect(
      page.getByRole('button', { name: `techtalk/${pr} (レビュー中)` }).first(),
    ).toBeVisible()
  }

  await expect(
    page.getByRole('button', {
      name: `techtalk/backend#102 (レビュー中)、他チームの PR (${PLATFORM})`,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'techtalk/backend#104 (レビュー中)、他チームの PR',
    }),
  ).toBeVisible()
  const aliceRow = page
    .getByRole('link', { name: /Alice Chen/ })
    .last()
    .locator('..')
  await expect(aliceRow.getByText('リーダー')).toBeVisible()
  await expect(aliceRow.getByText('4', { exact: true })).toBeVisible()
  await expect(page.getByRole('separator', { name: '上限' })).toHaveCount(1)
  await expect(aliceRow.getByRole('separator', { name: '上限' })).toHaveCount(1)

  const dianaRow = page.getByRole('link', { name: /Diana/ }).locator('..')
  await expect(dianaRow.getByText('オブザーバー')).toBeVisible()
  await expect(
    dianaRow.getByRole('button', { name: /他チームの PR/ }),
  ).toHaveCount(2)

  await expect(
    page.getByRole('heading', { name: 'チーム外のレビュアー' }),
  ).toBeVisible()
  const bobRow = page.getByRole('link', { name: /Bob Smith/ }).locator('..')
  await expect(bobRow.getByRole('button')).toHaveCount(2)
  // 他チームの #104 は bob が依頼のあとに修正依頼のレビューを出し済みなので、もう待ちに数えない
  await expect(bobRow.getByText(/件 \(他チーム\)/)).toHaveCount(0)
  await expect(bobRow.getByRole('separator')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Evan/ })).toHaveCount(0)
  await expect(page.getByText('他チームの PR', { exact: true })).toBeVisible()
  await capture('review-stacks-web')

  await page
    .getByRole('button', {
      name: `techtalk/backend#102 (レビュー中)、他チームの PR (${PLATFORM})`,
    })
    .click()
  await expect(
    page.getByRole('dialog').getByText(`他チームの PR (${PLATFORM})`),
  ).toBeVisible()
  await expect(
    page.getByRole('dialog').getByText('Implement SSO login flow'),
  ).toBeVisible()
  await capture('other-team-popover')
  await page.keyboard.press('Escape')

  await page.goto('/techtalk/workload')
  await expect(page.getByText('作成した PR (オープン)')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'チーム外のレビュアー' }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: /他チームの PR/ })).toHaveCount(
    0,
  )
  await capture('review-stacks-all-teams')

  const shotsDir = process.env.SHOTS_DIR
  if (shotsDir) {
    mkdirSync(shotsDir, { recursive: true })
    const hiContext = await context.browser().newContext({
      baseURL,
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      locale: 'ja-JP',
      timezoneId: 'Asia/Tokyo',
      storageState: await context.storageState(),
    })
    const hi = await hiContext.newPage()
    await hi.goto(`/techtalk/workload?team=${webId}`)
    await expect(
      hi.getByRole('heading', { name: 'チーム外のレビュアー' }),
    ).toBeVisible()
    await hi.screenshot({
      path: path.join(shotsDir, '01-review-stacks-team.png'),
      animations: 'disabled',
    })
    await hi
      .getByRole('button', {
        name: `techtalk/backend#102 (レビュー中)、他チームの PR (${PLATFORM})`,
      })
      .click()
    await expect(
      hi.getByRole('dialog').getByText('Implement SSO login flow'),
    ).toBeVisible()
    await hi.screenshot({
      path: path.join(shotsDir, '02-other-team-popover.png'),
      animations: 'disabled',
    })
    await hiContext.close()
  }

  await page.goto('/techtalk/settings/teams')
  for (const name of [WEB, PLATFORM]) {
    await teamRow(name).getByRole('button').last().click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: '削除' })
      .click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(teamRow(name)).toHaveCount(0)
  }
  await expect
    .poll(() => sql('tenant', 'select * from team_memberships'))
    .toEqual([])
  await setLanguage(page, expect, {
    label: '言語',
    option: 'English',
    lang: 'en',
  })
}
