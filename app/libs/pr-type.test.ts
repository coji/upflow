import { describe, expect, test } from 'vitest'
import { runWithLocale } from './locale.server'
import { PR_FILTER_TARGET_LABELS, PR_FILTER_TARGETS } from './pr-title-filter'
import { PR_TYPES, PR_TYPE_LABELS } from './pr-type'

describe('PR type and filter target labels', () => {
  test('follow the locale at the time they are read', async () => {
    const read = () => [
      ...PR_TYPES.map((t) => PR_TYPE_LABELS[t]()),
      ...PR_FILTER_TARGETS.map((t) => PR_FILTER_TARGET_LABELS[t]()),
    ]
    const en = await runWithLocale('en', async () => read())
    const ja = await runWithLocale('ja', async () => read())
    expect(en).toContain('Template merge')
    expect(ja).toContain('テンプレートのマージ')
    expect(ja).toContain('ブランチ')
    // 言語ごとにすべて埋まっていて、英語のまま残った名前がない
    expect(ja.every((label, i) => label !== en[i])).toBe(true)
  })
})
