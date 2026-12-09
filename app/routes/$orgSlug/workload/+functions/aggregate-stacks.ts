import {
  buildPRReviewerStatesMap,
  classifyPRReviewStatus,
  type PRReviewStatus,
  type SubmittedReviewRow,
} from '~/app/libs/review-status'
import { TEAM_ROLES, type TeamRole } from '~/app/libs/team-roles'

export interface StackPR {
  number: number
  repositoryId: string
  repo: string
  title: string
  url: string
  author: string
  authorDisplayName?: string
  createdAt: string
  complexity: string | null
  reviewStatus?: PRReviewStatus
  isDraft: boolean
  /**
   * Set on a team person's review request from a PR that is not the selected
   * team's: the teams the PR belongs to now, empty when it belongs to none.
   */
  otherTeamNames?: string[]
}

export interface PersonStack {
  login: string
  displayName: string
  prs: StackPR[]
}

export interface ReviewerStack extends PersonStack {
  /** The person's role in the selected team, when the team has people */
  role?: TeamRole
}

export interface OutsideReviewerStack extends PersonStack {
  /** Pending requests the person has on PRs outside the selected team */
  otherTeamCount: number
}

export interface TeamStacksData {
  authorStacks: PersonStack[]
  /**
   * Reviewers whose whole pending load is shown and held to `personalLimit`:
   * the selected team's people, or, with no team or a team with no people,
   * everyone with a request on the shown PRs.
   */
  reviewerStacks: ReviewerStack[]
  /**
   * People outside the selected team with requests on its PRs. Only those PRs
   * are listed. Empty unless the selected team has people.
   */
  outsideReviewerStacks: OutsideReviewerStack[]
  unassignedPRs: StackPR[]
  approvedAwaitingMergePRs: StackPR[]
  changesPendingPRs: StackPR[]
  personalLimit: number
}

interface OpenPRRow {
  author: string
  authorDisplayName: string | null
  number: number
  repositoryId: string
  repo: string
  title: string
  url: string
  pullRequestCreatedAt: string
  complexity: string | null
  isDraft: number
}

interface PendingReviewRow {
  reviewer: string
  reviewerDisplayName: string | null
  number: number
  repositoryId: string
  repo: string
  title: string
  url: string
  author: string
  pullRequestCreatedAt: string
  complexity: string | null
  isDraft: number
  /** Whether the PR is the selected team's; always true with no team selected */
  prInSelectedTeam: boolean
  /** The teams the PR belongs to now; read only for a team person's request */
  prTeamNames: string[]
}

interface TeamPerson {
  login: string
  role: TeamRole
}

export const DEFAULT_PERSONAL_LIMIT = 2
export interface AggregateTeamStacksInput {
  openPRs: OpenPRRow[]
  pendingReviews: PendingReviewRow[]
  reviewHistory?: SubmittedReviewRow[]
  personalLimit?: number
  /**
   * The selected team's people now. When non-empty, the reviewers split into
   * the team's people (all their requests) and outside reviewers (only the
   * team's PRs); otherwise only requests on the team's PRs are stacked.
   */
  teamPeople?: readonly TeamPerson[]
}

/** Each login's strongest role, keyed case-insensitively like GitHub logins */
function roleByLogin(teamPeople: readonly TeamPerson[]) {
  const roles = new Map<string, TeamRole>()
  for (const { login, role } of teamPeople) {
    const key = login.toLowerCase()
    const current = roles.get(key)
    if (!current || TEAM_ROLES.indexOf(role) < TEAM_ROLES.indexOf(current)) {
      roles.set(key, role)
    }
  }
  return roles
}

const byPRCountDesc = (a: PersonStack, b: PersonStack) =>
  b.prs.length - a.prs.length

function stackOf<S extends PersonStack>(
  stacks: Map<string, S>,
  login: string,
  create: () => S,
): S {
  let stack = stacks.get(login)
  if (!stack) {
    stack = create()
    stacks.set(login, stack)
  }
  return stack
}

export function aggregateTeamStacks({
  openPRs,
  pendingReviews,
  reviewHistory = [],
  personalLimit = DEFAULT_PERSONAL_LIMIT,
  teamPeople = [],
}: AggregateTeamStacksInput): TeamStacksData {
  const reviewerStatesByPR = buildPRReviewerStatesMap(
    reviewHistory,
    pendingReviews,
  )
  const pendingReviewerPRKeys = new Set<string>()
  for (const p of pendingReviews) {
    pendingReviewerPRKeys.add(`${p.repositoryId}:${p.number}`)
  }
  const authorDisplayNameByLogin = new Map<string, string>()
  for (const pr of openPRs) {
    if (pr.authorDisplayName) {
      authorDisplayNameByLogin.set(pr.author, pr.authorDisplayName)
    }
  }

  const authorMap = new Map<string, PersonStack>()
  const unassignedPRs: StackPR[] = []
  const approvedAwaitingMergePRs: StackPR[] = []
  const changesPendingPRs: StackPR[] = []

  for (const pr of openPRs) {
    const prKey = `${pr.repositoryId}:${pr.number}`
    const reviewerStates = reviewerStatesByPR.get(prKey)
    const hasPendingReviewer = pendingReviewerPRKeys.has(prKey)
    const reviewStatus = classifyPRReviewStatus(
      hasPendingReviewer,
      reviewerStates,
      pr.author,
    )
    const stackPR: StackPR = {
      number: pr.number,
      repositoryId: pr.repositoryId,
      repo: pr.repo,
      title: pr.title,
      url: pr.url,
      author: pr.author,
      authorDisplayName: pr.authorDisplayName ?? undefined,
      createdAt: pr.pullRequestCreatedAt,
      complexity: pr.complexity,
      reviewStatus,
      isDraft: pr.isDraft === 1,
    }

    stackOf(authorMap, pr.author, () => ({
      login: pr.author,
      displayName: pr.authorDisplayName ?? pr.author,
      prs: [],
    })).prs.push(stackPR)

    if (!hasPendingReviewer) {
      if (reviewStatus === 'approved-awaiting-merge') {
        approvedAwaitingMergePRs.push(stackPR)
      } else if (reviewStatus === 'changes-pending') {
        changesPendingPRs.push(stackPR)
      } else {
        unassignedPRs.push(stackPR)
      }
    }
  }
  const authorStacks = [...authorMap.values()].sort(byPRCountDesc)

  const roles = roleByLogin(teamPeople)
  const splitByTeam = roles.size > 0
  const reviewerMap = new Map<string, ReviewerStack>()
  const outsideMap = new Map<string, OutsideReviewerStack>()
  const seenPRs = new Map<string, Set<string>>()
  for (const row of pendingReviews) {
    const prKey = `${row.repositoryId}:${row.number}`
    let seen = seenPRs.get(row.reviewer)
    if (!seen) {
      seen = new Set()
      seenPRs.set(row.reviewer, seen)
    }
    if (seen.has(prKey)) continue
    seen.add(prKey)

    const stackPR: StackPR = {
      number: row.number,
      repositoryId: row.repositoryId,
      repo: row.repo,
      title: row.title,
      url: row.url,
      author: row.author,
      authorDisplayName: authorDisplayNameByLogin.get(row.author),
      createdAt: row.pullRequestCreatedAt,
      complexity: row.complexity,
      reviewStatus: 'in-review',
      isDraft: row.isDraft === 1,
    }
    const person = {
      login: row.reviewer,
      displayName: row.reviewerDisplayName ?? row.reviewer,
    }

    if (!splitByTeam) {
      if (row.prInSelectedTeam) {
        stackOf(reviewerMap, row.reviewer, () => ({
          ...person,
          prs: [],
        })).prs.push(stackPR)
      }
      continue
    }
    const role = roles.get(row.reviewer.toLowerCase())
    if (role) {
      stackOf(reviewerMap, row.reviewer, () => ({
        ...person,
        role,
        prs: [],
      })).prs.push(
        row.prInSelectedTeam
          ? stackPR
          : { ...stackPR, otherTeamNames: row.prTeamNames },
      )
    } else {
      const stack = stackOf(outsideMap, row.reviewer, () => ({
        ...person,
        otherTeamCount: 0,
        prs: [],
      }))
      if (row.prInSelectedTeam) {
        stack.prs.push(stackPR)
      } else {
        stack.otherTeamCount++
      }
    }
  }
  const reviewerStacks = [...reviewerMap.values()].sort(byPRCountDesc)
  const outsideReviewerStacks = [...outsideMap.values()]
    .filter((stack) => stack.prs.length > 0)
    .sort(byPRCountDesc)

  return {
    authorStacks,
    reviewerStacks,
    outsideReviewerStacks,
    unassignedPRs,
    approvedAwaitingMergePRs,
    changesPendingPRs,
    personalLimit,
  }
}
