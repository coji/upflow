/** PR サイズ (順序付き 5 段階) の評価指標 */

export function exactRate(pairs: [number, number][]) {
  return pairs.filter(([a, b]) => a === b).length / Math.max(1, pairs.length)
}

export function within1Rate(pairs: [number, number][]) {
  return (
    pairs.filter(([a, b]) => Math.abs(a - b) <= 1).length /
    Math.max(1, pairs.length)
  )
}

/** 二次重み付き kappa。1 で完全一致、0 で偶然と同程度。大きくずれるほど強く減点する */
export function quadraticKappa(pairs: [number, number][], k = 5) {
  const n = pairs.length
  if (n === 0) return Number.NaN
  const O = Array.from({ length: k }, () => Array.from({ length: k }, () => 0))
  const ha = Array.from({ length: k }, () => 0)
  const hb = Array.from({ length: k }, () => 0)
  for (const [a, b] of pairs) {
    O[a][b]++
    ha[a]++
    hb[b]++
  }
  let num = 0
  let den = 0
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const w = (i - j) ** 2 / (k - 1) ** 2
      num += w * O[i][j]
      den += (w * ha[i] * hb[j]) / n
    }
  return den === 0 ? 1 : 1 - num / den
}

export function f1(truth: boolean[], pred: boolean[]) {
  let tp = 0
  let fp = 0
  let fn = 0
  truth.forEach((t, i) => {
    if (t && pred[i]) tp++
    else if (pred[i]) fp++
    else if (t) fn++
  })
  return tp + fp + fn === 0 ? Number.NaN : (2 * tp) / (2 * tp + fp + fn)
}

export function quantile(xs: number[], q: number) {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0
}

/** k 分割の fold 番号を、seed 固定の擬似乱数で割り当てる */
export function foldAssignments(n: number, k: number, seed = 1): number[] {
  let s = seed | 0
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const idx = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[idx[i], idx[j]] = [idx[j], idx[i]]
  }
  const folds: number[] = Array.from({ length: n }, () => 0)
  idx.forEach((orig, pos) => {
    folds[orig] = pos % k
  })
  return folds
}
