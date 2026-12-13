import type { Locale } from '~/app/paraglide/runtime'

/** 言語を指定すればその言語で、省略すれば今の言語で文言を返す */
export type LocalizedMessage = (options?: { locale?: Locale }) => string

/**
 * 画面にそのまま出してよいエラー。文言は投げた時点ではなく、表示するときの
 * 言語で作る。`message` はログ用に英語で持つ。原因がフォームの 1 つの欄に
 * あるときは `field` にその欄の名前を入れると、その欄のエラーとして出る。
 *
 * @example new AppError((o) => m.members_cannot_remove_yourself({}, o))
 * @example new AppError((o) => m.teams_error_duplicate_name({ name }, o), { field: 'name' })
 */
export class AppError extends Error {
  readonly localize: LocalizedMessage
  readonly field: string | undefined

  constructor(localize: LocalizedMessage, options?: { field?: string }) {
    super(localize({ locale: 'en' }))
    this.name = 'AppError'
    this.localize = localize
    this.field = options?.field
  }
}
