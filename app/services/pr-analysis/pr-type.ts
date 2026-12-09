import type { PrType, PrTypeWarning } from '~/app/libs/pr-type'

const RELEASE_TITLE = [
  /^(\[[^\]]*\]\s*)*release[\s:]+v?\d/i,
  /^chore(\([^)]*\))?!?:\s*release\s+v?\d/i,
  /\brelease\s+([a-z]+[- ]?)?v?\d+\.\d+/i,
]
const RELEASE_BRANCH = /^(release\/|release-please--)/i
const DEPLOY_SOURCE_BRANCHES = new Set(['main', 'master'])
const DEPLOY_TARGET_BRANCHES = new Set(['production', 'prod'])

const TEMPLATE_MERGE_TITLE = /^merged .+ into /i
const TEMPLATE_BRANCH = /^(template\/|template_update-)/i

const DEPENDENCY_BRANCH = /(^|[/-])(renovate|dependabot)([/-]|$)/i
const DEPENDENCY_TITLE =
  /(^\w+\(deps(-dev)?\)!?:|^bump\s|\bdependenc(y|ies)\b|^update\s+\S+\s+to\s)/i

const WORK_BRANCH = /^(feature|feat|fix|bugfix|hotfix|issue|topic)\//i

export interface PrTypeInput {
  title: string
  sourceBranch: string
  targetBranch: string
  authorIsBot: boolean
}

export interface PrTypeResult {
  prType: PrType
  prTypeWarning: PrTypeWarning | null
}

export function classifyPrType(input: PrTypeInput): PrTypeResult {
  const title = input.title.trim()
  const source = input.sourceBranch.trim()
  const target = input.targetBranch.trim()

  const releaseByTitle = RELEASE_TITLE.some((re) => re.test(title))
  const releaseByBranch =
    RELEASE_BRANCH.test(source) ||
    (DEPLOY_SOURCE_BRANCHES.has(source.toLowerCase()) &&
      DEPLOY_TARGET_BRANCHES.has(target.toLowerCase()))
  const templateByTitle = TEMPLATE_MERGE_TITLE.test(title)
  const templateByBranch = TEMPLATE_BRANCH.test(source)

  const isRelease = releaseByTitle || releaseByBranch
  const isTemplate = templateByTitle || templateByBranch

  const conflict =
    (isRelease && isTemplate) ||
    ((releaseByTitle || templateByTitle) &&
      !releaseByBranch &&
      !templateByBranch &&
      WORK_BRANCH.test(source))
  const prTypeWarning: PrTypeWarning | null = conflict
    ? 'signal-conflict'
    : null

  if (isRelease) return { prType: 'release', prTypeWarning }
  if (isTemplate) return { prType: 'template-merge', prTypeWarning }
  if (
    input.authorIsBot &&
    (DEPENDENCY_BRANCH.test(source) || DEPENDENCY_TITLE.test(title))
  ) {
    return { prType: 'dependency', prTypeWarning }
  }
  return { prType: 'normal', prTypeWarning }
}
