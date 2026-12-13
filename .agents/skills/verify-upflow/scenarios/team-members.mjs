// features/teams.md の「メンバー」journey。日本語の画面で、チームに人を足し、役割を変え、
// チームから外す。DB の行 (履歴が残ること)、GitHub ユーザー一覧のチーム列、
// Review Stacks のチーム絞り込み (作成者の所属で PR が入る) で確かめる。
// SHOTS_DIR を渡すと、説明用の screenshot を deviceScaleFactor 2 で別に残す。
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const TEAM = 'Verify Platform'

// Select は <Label> で名前が付いているので、accessible name (Language / 言語) で探す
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
  // 説明用の screenshot は deviceScaleFactor 2 の別の context で、同じログインのまま撮る
  const shotsDir = process.env.SHOTS_DIR
  let hiPage
  const shot = async (name, prepare) => {
    if (!shotsDir) return
    if (!hiPage) {
      mkdirSync(shotsDir, { recursive: true })
      const hiContext = await context.browser().newContext({
        baseURL,
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
        locale: 'ja-JP',
        timezoneId: 'Asia/Tokyo',
        storageState: await context.storageState(),
      })
      hiPage = await hiContext.newPage()
    }
    await prepare(hiPage)
    // sheet と dialog の開くアニメーションが終わるのを待つ
    await hiPage.waitForTimeout(700)
    await hiPage.screenshot({ path: path.join(shotsDir, `${name}.png`) })
  }
  const memberships = () =>
    sql(
      'tenant',
      `select tm.login, tm.role, tm.effective_from, tm.effective_to
         from team_memberships tm join teams t on t.id = tm.team_id
        where t.name = ? order by tm.login, tm.created_at, tm.effective_from`,
      [TEAM],
    )
  expect(sql('tenant', 'select * from team_memberships')).toEqual([])

  await setLanguage(page, expect, {
    label: 'Language',
    option: '日本語',
    lang: 'ja',
  })

  // チームを作る
  await page.getByRole('link', { name: 'チーム', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'チーム' })).toBeVisible()
  await expect(
    page.getByText(
      'PR は、作成者がリーダーかメンバーとして所属するチームに入ります。',
      {
        exact: false,
      },
    ),
  ).toBeVisible()
  await page.getByRole('textbox', { name: 'チーム名' }).fill(TEAM)
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const teamRow = page.getByRole('row', { name: new RegExp(TEAM) })
  await expect(teamRow.getByRole('button', { name: '0 人' })).toBeVisible()
  await capture('team-added')

  // メンバーの sheet を開く
  await teamRow.getByRole('button', { name: '0 人' }).click()
  const sheet = page.getByRole('dialog', { name: `${TEAM} のメンバー` })
  await expect(sheet).toBeVisible()
  await expect(
    sheet.getByText('メンバーはまだいません。', { exact: false }),
  ).toBeVisible()
  await capture('members-empty')

  const addMember = async (search, option, role) => {
    await sheet.getByRole('combobox', { name: 'GitHub ユーザー' }).click()
    await page.getByPlaceholder('名前かログイン名で検索').fill(search)
    await page.getByRole('option', { name: option }).click()
    if (role) {
      await sheet.getByRole('combobox', { name: '役割', exact: true }).click()
      await page.getByRole('option', { name: role, exact: true }).click()
    }
    await sheet.getByRole('button', { name: '追加', exact: true }).click()
  }

  // alice をメンバーで、bob をオブザーバーで足す (開始日は既定の今日)
  await addMember('alice', /Alice Chen/)
  await expect(sheet.getByRole('row', { name: /Alice Chen/ })).toBeVisible()
  await addMember('bob', /Bob Smith/, 'オブザーバー')
  await expect(sheet.getByRole('row', { name: /Bob Smith/ })).toBeVisible()
  await expect.poll(() => memberships().length).toBe(2)
  const afterAdd = memberships()
  record('db-after-add', afterAdd)
  expect(
    afterAdd.map(({ login, role, effective_to }) => [
      login,
      role,
      effective_to,
    ]),
  ).toEqual([
    ['alice', 'member', null],
    ['bob', 'observer', null],
  ])
  // 開始は組織のタイムゾーン (Asia/Tokyo) の今日 0 時
  const todayJst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
  }).format(new Date())
  const todayStartUtc = new Date(`${todayJst}T00:00:00+09:00`)
    .toISOString()
    .replace('.000Z', 'Z')
  expect(afterAdd.map((r) => r.effective_from)).toEqual([
    todayStartUtc,
    todayStartUtc,
  ])

  // すでに所属している人は選べない
  await sheet.getByRole('combobox', { name: 'GitHub ユーザー' }).click()
  await page.getByPlaceholder('名前かログイン名で検索').fill('alice')
  await expect(
    page.getByRole('option', { name: /Alice Chen/ }),
  ).toHaveAttribute('aria-disabled', 'true')
  await capture('picker-in-team')
  // Escape は 1 回目で検索語を消し、2 回目でポップオーバーを閉じる (UI SDK の Command)
  await page.keyboard.press('Escape')
  await expect(page.getByPlaceholder('名前かログイン名で検索')).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(page.getByPlaceholder('名前かログイン名で検索')).toBeHidden()

  // alice をリーダーにする。今日入った人なので、その日のうちの直しとして行をそのまま書き換える
  // (別の日に入った人なら今の行を閉じて新しい行が始まる。mutations.server.test.ts で確かめている)
  await sheet.getByRole('combobox', { name: 'Alice Chen の役割' }).click()
  await page.getByRole('option', { name: 'リーダー', exact: true }).click()
  await expect(
    page.getByText('Alice Chen の役割をメンバーからリーダーに変更しました'),
  ).toBeVisible()
  await expect(
    sheet.getByRole('combobox', { name: 'Alice Chen の役割' }),
  ).toHaveText('リーダー')
  await expect
    .poll(() => memberships().find((r) => r.login === 'alice')?.role)
    .toBe('leader')
  const afterRole = memberships()
  record('db-after-role-change', afterRole)
  expect(afterRole.filter((r) => r.login === 'alice')).toEqual([
    {
      login: 'alice',
      role: 'leader',
      effective_from: todayStartUtc,
      effective_to: null,
    },
  ])
  await capture('role-changed')
  await shot('01-team-members-sheet', async (p) => {
    await p.goto('/techtalk/settings/teams')
    await p
      .getByRole('row', { name: new RegExp(TEAM) })
      .getByRole('button', { name: '2 人' })
      .click()
    await expect(
      p.getByRole('dialog', { name: `${TEAM} のメンバー` }),
    ).toBeVisible()
  })
  await shot('02-remove-confirm', async (p) => {
    await p.getByRole('button', { name: 'Bob Smith をチームから外す' }).click()
    await expect(
      p.getByRole('alertdialog', { name: 'チームから外す' }),
    ).toBeVisible()
  })

  // bob をチームから外す。外れる日の既定は今日
  await sheet
    .getByRole('button', { name: 'Bob Smith をチームから外す' })
    .click()
  const confirm = page.getByRole('alertdialog', { name: 'チームから外す' })
  await expect(confirm).toBeVisible()
  await expect(confirm.getByLabel('外れる日')).toHaveValue(todayJst)
  await capture('remove-confirm')
  await confirm.getByRole('button', { name: '外す', exact: true }).click()
  await expect(confirm).toHaveCount(0)
  await expect(sheet.getByRole('row', { name: /Bob Smith/ })).toHaveCount(0)
  await expect
    .poll(() => memberships().find((r) => r.login === 'bob')?.effective_to)
    .toBe(todayStartUtc)
  record('db-after-remove', memberships())
  await capture('member-removed')
  await page.keyboard.press('Escape')
  await expect(teamRow.getByRole('button', { name: '1 人' })).toBeVisible()

  // GitHub ユーザー一覧のチーム列
  // sidebar の link の名前は GitHub のアイコンの alt が頭に付く
  await page.getByRole('link', { name: /GitHub ユーザー$/ }).click()
  await expect(page.getByRole('columnheader', { name: 'チーム' })).toBeVisible()
  await expect(
    page.getByRole('row', { name: /alice/ }).getByText(`${TEAM} (リーダー)`),
  ).toBeVisible()
  await expect(
    page.getByRole('row', { name: /bob/ }).getByText(TEAM),
  ).toHaveCount(0)
  await capture('github-users-teams')
  await shot('03-github-users-teams', async (p) => {
    await p.goto('/techtalk/settings/github-users')
    await expect(p.getByText(`${TEAM} (リーダー)`)).toBeVisible()
  })
  await hiPage?.context().close()

  // Review Stacks をこのチームで絞ると、どのリポジトリにもチームが無くても
  // リーダーの alice が書いた PR (#101, #106) だけが作成した PR に入る。
  // bob の #102 は alice が受けているレビュー依頼として、他チームの印付きで 1 回だけ出る
  const [{ id: teamId }] = sql(
    'tenant',
    'select id from teams where name = ?',
    [TEAM],
  )
  await page.goto(`/techtalk/workload?team=${teamId}`)
  await expect(page.getByText('作成した PR (オープン)')).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^techtalk\/frontend#101 / }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^techtalk\/backend#106 / }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^techtalk\/backend#102 / }),
  ).toHaveCount(1)
  await expect(
    page.getByRole('button', {
      name: 'techtalk/backend#102 (レビュー中)、他チームの PR',
    }),
  ).toBeVisible()
  await capture('review-stacks-team')

  // 後片付け: チームを消す (所属も消える) と、言語を英語に戻す
  await page.goto('/techtalk/settings/teams')
  await teamRow.getByRole('button').last().click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '削除' })
    .click()
  // 確認ダイアログが開いている間は表全体が aria-hidden なので、閉じてから行を見る
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(teamRow).toHaveCount(0)
  await expect
    .poll(() => sql('tenant', 'select * from team_memberships'))
    .toEqual([])
  await setLanguage(page, expect, {
    label: '言語',
    option: 'English',
    lang: 'en',
  })
}
