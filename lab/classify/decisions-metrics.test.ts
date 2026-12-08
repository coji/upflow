import { describe, expect, test } from 'vitest'
import {
  exactRate,
  f1,
  foldAssignments,
  quadraticKappa,
  quantile,
  within1Rate,
} from './decisions-metrics'

describe('decisions metrics', () => {
  test('agreement rates', () => {
    const pairs: [number, number][] = [
      [0, 0],
      [1, 2],
      [3, 0],
      [4, 4],
    ]
    expect(exactRate(pairs)).toBe(0.5)
    expect(within1Rate(pairs)).toBe(0.75)
  })

  test('quadratic kappa is 1 for perfect agreement and penalizes far misses more', () => {
    const perfect: [number, number][] = [0, 1, 2, 3, 4].map((i) => [i, i])
    expect(quadraticKappa(perfect)).toBeCloseTo(1)
    const near: [number, number][] = [0, 1, 2, 3, 4].map((i) => [
      i,
      Math.min(4, i + 1),
    ])
    const far: [number, number][] = [0, 1, 2, 3, 4].map((i) => [i, 4 - i])
    expect(quadraticKappa(near)).toBeGreaterThan(quadraticKappa(far))
  })

  test('f1', () => {
    expect(f1([true, true, false], [true, false, true])).toBeCloseTo(0.5)
    expect(f1([false], [false])).toBeNaN()
  })

  test('quantile', () => {
    expect(quantile([5, 1, 3, 2, 4], 0.5)).toBe(3)
  })

  test('folds are balanced and deterministic', () => {
    const a = foldAssignments(10, 5, 42)
    expect(a).toEqual(foldAssignments(10, 5, 42))
    for (let f = 0; f < 5; f++) expect(a.filter((x) => x === f)).toHaveLength(2)
  })
})
