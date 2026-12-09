/**
 * 多クラスのロジスティック回帰 (softmax 回帰)。
 * Decisions API の回答確率をまとめて最終サイズを決める小さな分類器で、推論は行列積 1 回で済む。
 * 学習は lab/classify/decisions.ts から呼び、重みを size-model.json に保存する。
 */

export interface SoftmaxWeights {
  /** [クラス][特徴量] */
  weights: number[][]
  /** [クラス] */
  bias: number[]
}

export function predictProba(model: SoftmaxWeights, x: number[]): number[] {
  const logits = model.weights.map(
    (w, k) => model.bias[k] + w.reduce((s, wi, i) => s + wi * x[i], 0),
  )
  const max = Math.max(...logits)
  const exps = logits.map((z) => Math.exp(z - max))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map((e) => e / sum)
}

export interface TrainOptions {
  /** L2 正則化の強さの逆数 (scikit-learn の C と同じ意味。小さいほど強く正則化) */
  c?: number
  iterations?: number
  learningRate?: number
}

/**
 * 交差エントロピー + L2 (bias は除く) を Adam で最小化する。
 * 目的関数は scikit-learn の LogisticRegression(C) と同じ: C * Σ logloss + ||W||² / 2
 */
export function trainSoftmaxRegression(
  X: number[][],
  y: number[],
  numClasses: number,
  options: TrainOptions = {},
): SoftmaxWeights {
  const { c = 0.1, iterations = 3000, learningRate = 0.05 } = options
  const n = X.length
  const d = X[0]?.length ?? 0
  if (n === 0 || n !== y.length)
    throw new Error('X and y must be non-empty and the same length')
  const W = Array.from({ length: numClasses }, () =>
    Array.from({ length: d }, () => 0),
  )
  const b = Array.from({ length: numClasses }, () => 0)
  // Adam のモーメント
  const mW = W.map((r) => r.map(() => 0))
  const vW = W.map((r) => r.map(() => 0))
  const mb = b.map(() => 0)
  const vb = b.map(() => 0)
  const beta1 = 0.9
  const beta2 = 0.999
  const eps = 1e-8
  // 目的関数を n で割ったもの: mean logloss + ||W||² / (2 C n)
  const l2 = 1 / (c * n)

  for (let t = 1; t <= iterations; t++) {
    const gW = W.map((r) => r.map(() => 0))
    const gb = b.map(() => 0)
    for (let i = 0; i < n; i++) {
      const p = predictProba({ weights: W, bias: b }, X[i])
      for (let k = 0; k < numClasses; k++) {
        const err = (p[k] - (y[i] === k ? 1 : 0)) / n
        gb[k] += err
        const row = gW[k]
        const xi = X[i]
        for (let j = 0; j < d; j++) row[j] += err * xi[j]
      }
    }
    for (let k = 0; k < numClasses; k++) {
      for (let j = 0; j < d; j++) {
        const g = gW[k][j] + l2 * W[k][j]
        mW[k][j] = beta1 * mW[k][j] + (1 - beta1) * g
        vW[k][j] = beta2 * vW[k][j] + (1 - beta2) * g * g
        const mHat = mW[k][j] / (1 - beta1 ** t)
        const vHat = vW[k][j] / (1 - beta2 ** t)
        W[k][j] -= (learningRate * mHat) / (Math.sqrt(vHat) + eps)
      }
      const g = gb[k]
      mb[k] = beta1 * mb[k] + (1 - beta1) * g
      vb[k] = beta2 * vb[k] + (1 - beta2) * g * g
      const mHat = mb[k] / (1 - beta1 ** t)
      const vHat = vb[k] / (1 - beta2 ** t)
      b[k] -= (learningRate * mHat) / (Math.sqrt(vHat) + eps)
    }
  }
  return { weights: W, bias: b }
}
