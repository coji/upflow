import { describe, expect, test } from 'vitest'
import { extractTerms, pickMachineId } from './fetch-confidential-terms.mjs'

const seedText = `
  organization: { name: 'Example Inc', slug: 'example' },
`

describe('extractTerms', () => {
  test('組織ごとの id・slug・名前・GitHub の org 名を取り、重複を除いて並べる', () => {
    const output = [
      'org_aaa111|acme|Acme Corp|acme-gh,acme-gh',
      'org_bbb222|beta|株式会社ベータ|',
      '',
    ].join('\n')
    expect(extractTerms(output, seedText)).toEqual(
      [
        'Acme Corp',
        'acme',
        'acme-gh',
        'beta',
        'org_aaa111',
        'org_bbb222',
        '株式会社ベータ',
      ].sort(),
    )
  })

  test('slug か名前が seed にある組織は、その組織の語をすべて除く', () => {
    const output = [
      'org_seed01|example|Example Inc|example-gh',
      'org_ccc333|gamma|Gamma|',
    ].join('\n')
    expect(extractTerms(output, seedText)).toEqual(
      ['Gamma', 'gamma', 'org_ccc333'].sort(),
    )
  })

  test('seed の語を部分に含むだけの組織は除かない', () => {
    expect(extractTerms('org_ddd444|examples-co|Ex|', seedText)).toEqual(
      ['examples-co', 'org_ddd444'].sort(),
    )
  })

  test('2 文字以下の語は捨てる (誤検知が多いため)', () => {
    expect(extractTerms('org_eee555|zz|Z|', seedText)).toEqual(['org_eee555'])
  })
})

describe('pickMachineId', () => {
  test('started のマシンを選び、なければ先頭を選ぶ', () => {
    expect(
      pickMachineId([
        { id: 'm1', state: 'stopped' },
        { id: 'm2', state: 'started' },
      ]),
    ).toBe('m2')
    expect(pickMachineId([{ id: 'm1', state: 'stopped' }])).toBe('m1')
  })

  test('配列でない・空なら undefined', () => {
    expect(pickMachineId([])).toBeUndefined()
    expect(pickMachineId(null)).toBeUndefined()
  })
})
