const SHEET_URL = /\/spreadsheets\/d\/([\w-]+)/

/**
 * The sheet's ID from what was pasted: the sheet's URL as copied from the
 * browser, or the ID alone.
 */
export function toSheetId(input: string): string {
  return SHEET_URL.exec(input)?.[1] ?? input
}
