import { describe, expect, test } from 'vitest'
import { HIDDEN_PR_REASONS } from '~/app/libs/hidden-prs'
import {
  hiddenPrsMenuTrigger,
  setReasonHidden,
  visibleReasons,
} from './hidden-prs-menu'

const apply = (
  search: string,
  ...changes: [Parameters<typeof setReasonHidden>[1], boolean][]
) =>
  changes
    .reduce(
      (params, [reason, hidden]) => setReasonHidden(params, reason, hidden),
      new URLSearchParams(search),
    )
    .toString()

describe('setReasonHidden', () => {
  test('PR types are shown by adding them to ?prTypes= and hidden by removing them', () => {
    expect(apply('', ['release', false])).toBe('prTypes=release')
    expect(apply('', ['dependency', false], ['release', false])).toBe(
      'prTypes=release%2Cdependency',
    )
    expect(apply('prTypes=release', ['release', true])).toBe('')
  })

  test('drafts are hidden with ?hideDrafts=1', () => {
    expect(apply('', ['draft', true])).toBe('hideDrafts=1')
    expect(apply('hideDrafts=1', ['draft', false])).toBe('')
  })

  test('title/branch filters are shown with ?showFiltered=1', () => {
    expect(apply('', ['filter', false])).toBe('showFiltered=1')
    expect(apply('showFiltered=1', ['filter', true])).toBe('')
  })

  test('showing every reason reveals everything and keeps other params', () => {
    const params = HIDDEN_PR_REASONS.reduce(
      (p, reason) => setReasonHidden(p, reason, false),
      new URLSearchParams('team=a&hideDrafts=1'),
    )
    expect(Object.fromEntries(params)).toEqual({
      team: 'a',
      prTypes: 'release,template-merge,dependency',
      showFiltered: '1',
    })
  })
})

describe('visibleReasons', () => {
  test('keeps the filter and draft rows at zero, drops idle zero type rows', () => {
    const rows = visibleReasons({
      hiddenCount: 3,
      reasons: [
        { reason: 'release', active: true, count: 3 },
        { reason: 'template-merge', active: true, count: 0 },
        { reason: 'dependency', active: false, count: 0 },
        { reason: 'draft', active: false, count: 0 },
        { reason: 'filter', active: true, count: 0 },
      ],
    })
    expect(rows.map((r) => r.reason)).toEqual([
      'release',
      'dependency',
      'draft',
      'filter',
    ])
  })
})

describe('hiddenPrsMenuTrigger', () => {
  test('a labelled button while some PR is hidden', () => {
    expect(
      hiddenPrsMenuTrigger({
        hiddenCount: 2,
        reasons: [{ reason: 'dependency', active: true, count: 2 }],
      }),
    ).toBe('labelled')
  })

  test('a labelled button when the viewer showed hidden PRs, to undo it', () => {
    expect(
      hiddenPrsMenuTrigger({
        hiddenCount: 0,
        reasons: [{ reason: 'filter', active: false, count: 4 }],
      }),
    ).toBe('labelled')
    expect(
      hiddenPrsMenuTrigger({
        hiddenCount: 0,
        reasons: [{ reason: 'release', active: false, count: 1 }],
      }),
    ).toBe('labelled')
  })

  test('only its icon when nothing is hidden but drafts could be', () => {
    expect(
      hiddenPrsMenuTrigger({
        hiddenCount: 0,
        reasons: [
          { reason: 'release', active: true, count: 0 },
          { reason: 'draft', active: false, count: 2 },
          { reason: 'filter', active: true, count: 0 },
        ],
      }),
    ).toBe('icon')
  })

  test('no button when nothing is hidden and nothing could be', () => {
    expect(
      hiddenPrsMenuTrigger({
        hiddenCount: 0,
        reasons: [
          { reason: 'draft', active: false, count: 0 },
          { reason: 'filter', active: true, count: 0 },
        ],
      }),
    ).toBe('none')
  })
})
