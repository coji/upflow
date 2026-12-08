import { escapeXml } from '~/app/libs/escape-xml'

export interface PRInput {
  repositoryId: string
  number: number
  title: string
  author: string | null
  body: string | null
  sourceBranch: string | null
  targetBranch: string | null
  additions: number | null
  deletions: number | null
  changedFiles: number | null
  files: { path: string; additions: number; deletions: number }[]
}

/** PR メタデータを LLM に渡す `<pr>` XML にする。分類器 (generateContent / Decisions API) で共通。 */
export function buildPRXml(pr: PRInput): string {
  const fileList =
    pr.files.length > 0
      ? pr.files
          .slice(0, 30)
          .map((f) => `  ${f.path} (+${f.additions}/-${f.deletions})`)
          .join('\n') +
        (pr.files.length > 30 ? `\n  ... (${pr.files.length} files total)` : '')
      : '(no file list available)'

  const branchesTag =
    pr.sourceBranch && pr.targetBranch
      ? `\n  <branches>${escapeXml(pr.sourceBranch)} → ${escapeXml(pr.targetBranch)}</branches>`
      : ''

  const descriptionTag = pr.body
    ? `\n  <description>${escapeXml(pr.body.slice(0, 2000))}</description>`
    : ''

  return `<pr>
  <number>${pr.number}</number>
  <title>${escapeXml(pr.title)}</title>
  <author>${escapeXml(pr.author ?? 'unknown')}</author>${branchesTag}
  <stats additions="${pr.additions ?? 0}" deletions="${pr.deletions ?? 0}" files="${pr.changedFiles ?? 0}" />${descriptionTag}
  <files>
${fileList}
  </files>
</pr>`
}
