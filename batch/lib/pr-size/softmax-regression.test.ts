import { describe, expect, test } from 'vitest'
import { predictProba, trainSoftmaxRegression } from './softmax-regression'

describe('predictProba', () => {
  test('returns a distribution that sums to 1 and follows the logits', () => {
    const p = predictProba({ weights: [[1], [0], [-1]], bias: [0, 0, 0] }, [2])
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    expect(p[0]).toBeGreaterThan(p[1])
    expect(p[1]).toBeGreaterThan(p[2])
  })

  test('stays finite for large logits', () => {
    const p = predictProba({ weights: [[1000], [0]], bias: [0, 0] }, [10])
    expect(p[0]).toBeCloseTo(1)
    expect(p.every(Number.isFinite)).toBe(true)
  })
})

describe('trainSoftmaxRegression', () => {
  test('learns three separable classes on one feature', () => {
    const X: number[][] = []
    const y: number[] = []
    for (let i = 0; i < 30; i++) {
      const cls = i % 3
      X.push([cls * 2 + (i % 5) * 0.1])
      y.push(cls)
    }
    const model = trainSoftmaxRegression(X, y, 3, { c: 10, iterations: 2000 })
    const correct = X.filter((x, i) => {
      const p = predictProba(model, x)
      return p.indexOf(Math.max(...p)) === y[i]
    }).length
    expect(correct).toBe(X.length)
  })

  test('stronger regularization keeps weights smaller', () => {
    const X = [[0], [1], [2], [3]]
    const y = [0, 0, 1, 1]
    const loose = trainSoftmaxRegression(X, y, 2, { c: 100 })
    const tight = trainSoftmaxRegression(X, y, 2, { c: 0.01 })
    expect(Math.abs(tight.weights[0][0])).toBeLessThan(
      Math.abs(loose.weights[0][0]),
    )
  })

  test('rejects mismatched inputs', () => {
    expect(() => trainSoftmaxRegression([[1]], [0, 1], 2)).toThrow()
  })
})
