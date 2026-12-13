export const TAG_PATTERN_MAX_LENGTH = 200

/** タグ名の正規表現。長すぎるか書き方が誤っていれば null */
export function compileTagPattern(pattern: string): RegExp | null {
  if (pattern.length > TAG_PATTERN_MAX_LENGTH) return null
  try {
    return new RegExp(pattern)
  } catch {
    return null
  }
}
