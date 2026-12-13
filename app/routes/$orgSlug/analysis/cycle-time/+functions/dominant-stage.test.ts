import { describe, expect, test } from 'vitest'
import { stageFocusStyle } from '../+components/stage-config'
import { dominantStage, type BottleneckMix } from './aggregate'

const mix = (ratios: Record<string, number>): BottleneckMix => {
  const slices = Object.entries(ratios).map(([stage, ratio]) => ({
    stage: stage as BottleneckMix['slices'][number]['stage'],
    value: ratio,
    ratio,
  }))
  return { slices, sum: slices.reduce((s, x) => s + x.value, 0) }
}

describe('dominantStage', () => {
  test('the largest share wins, whichever stage it is', () => {
    expect(
      dominantStage(mix({ coding: 0.05, pickup: 0.8, review: 0.15 })),
    ).toBe('pickup')
    expect(
      dominantStage(mix({ coding: 0.04, pickup: 0.08, review: 0.88 })),
    ).toBe('review')
  })

  test('no data has no dominant stage', () => {
    expect(dominantStage({ slices: [], sum: 0 })).toBe(null)
  })

  test('an even split below the threshold has no dominant stage', () => {
    expect(
      dominantStage(
        mix({ coding: 0.26, pickup: 0.25, review: 0.25, deploy: 0.24 }),
      ),
    ).toBe(null)
  })
})

describe('stageFocusStyle', () => {
  test('lights the dominant stage and mutes the others', () => {
    expect(stageFocusStyle('review')).toEqual({
      '--color-stage-coding': 'var(--stage-muted-coding)',
      '--color-stage-pickup': 'var(--stage-muted-pickup)',
      '--color-stage-review': 'var(--stage-focus)',
      '--color-stage-deploy': 'var(--stage-muted-deploy)',
    })
  })

  test('without a dominant stage the ramp is left alone', () => {
    expect(stageFocusStyle(null)).toEqual({})
  })
})
