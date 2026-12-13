export type PRReviewStatus =
  | 'in-review'
  | 'unassigned'
  | 'approved-awaiting-merge'
  | 'changes-pending'

export type PRReviewerState =
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'COMMENTED'
  | 'REQUESTED'

export interface PRReviewerStateEntry {
  login: string
  displayName: string
  state: PRReviewerState
  submittedAt?: string
}

export const REVIEW_STATUS_PRIORITY: Record<PRReviewStatus, number> = {
  'approved-awaiting-merge': 0,
  'changes-pending': 1,
  unassigned: 2,
  'in-review': 3,
}

interface PRKey {
  repositoryId: string
  number: number
}

export interface SubmittedReviewRow extends PRKey {
  reviewer: string
  reviewerDisplayName: string | null
  state: string
  submittedAt: string
}

export interface PendingReviewerRow extends PRKey {
  reviewer: string
  reviewerDisplayName: string | null
}

const REVIEWER_STATE_SORT_ORDER: Record<PRReviewerState, number> = {
  APPROVED: 0,
  CHANGES_REQUESTED: 1,
  COMMENTED: 2,
  REQUESTED: 3,
}

/** Review states that answer a review request */
export const SUBMITTED_REVIEW_STATES = [
  'APPROVED',
  'CHANGES_REQUESTED',
  'COMMENTED',
] as const satisfies readonly PRReviewerState[]

const isSubmittedReviewState = (state: string): state is PRReviewerState =>
  (SUBMITTED_REVIEW_STATES as readonly string[]).includes(state)

/**
 * Each reviewer's current state per PR: their latest submitted review, or
 * REQUESTED when they still owe one. `pendingReviews` must hold only requests
 * still owed (read through `reviewRequestPending`), so a pending request is
 * newer than any review from that reviewer and wins: it is a re-request.
 */
export function buildPRReviewerStatesMap(
  reviews: SubmittedReviewRow[],
  pendingReviews: PendingReviewerRow[],
): Map<string, PRReviewerStateEntry[]> {
  const byPR = new Map<string, Map<string, PRReviewerStateEntry>>()
  const getBucket = (prKey: string) => {
    let bucket = byPR.get(prKey)
    if (!bucket) {
      bucket = new Map()
      byPR.set(prKey, bucket)
    }
    return bucket
  }

  for (const r of reviews) {
    const state = r.state
    if (!isSubmittedReviewState(state)) continue
    const prKey = `${r.repositoryId}:${r.number}`
    const reviewerKey = r.reviewer.toLowerCase()
    const bucket = getBucket(prKey)
    const existing = bucket.get(reviewerKey)
    if (!existing || r.submittedAt > (existing.submittedAt ?? '')) {
      bucket.set(reviewerKey, {
        login: r.reviewer,
        displayName: r.reviewerDisplayName ?? r.reviewer,
        state,
        submittedAt: r.submittedAt,
      })
    }
  }

  for (const p of pendingReviews) {
    const prKey = `${p.repositoryId}:${p.number}`
    const reviewerKey = p.reviewer.toLowerCase()
    getBucket(prKey).set(reviewerKey, {
      login: p.reviewer,
      displayName: p.reviewerDisplayName ?? p.reviewer,
      state: 'REQUESTED',
    })
  }

  const result = new Map<string, PRReviewerStateEntry[]>()
  for (const [prKey, bucket] of byPR) {
    const entries = [...bucket.values()].sort((a, b) => {
      const d =
        REVIEWER_STATE_SORT_ORDER[a.state] - REVIEWER_STATE_SORT_ORDER[b.state]
      return d !== 0 ? d : a.login.localeCompare(b.login)
    })
    result.set(prKey, entries)
  }
  return result
}

export function classifyPRReviewStatus(
  hasPendingReviewer: boolean,
  statesForPR: PRReviewerStateEntry[] | undefined,
  author: string,
): PRReviewStatus {
  if (hasPendingReviewer) return 'in-review'
  const authorKey = author.toLowerCase()
  const submitted =
    statesForPR?.filter(
      (s) => s.state !== 'REQUESTED' && s.login.toLowerCase() !== authorKey,
    ) ?? []
  if (submitted.some((s) => s.state === 'APPROVED'))
    return 'approved-awaiting-merge'
  if (submitted.some((s) => s.state === 'CHANGES_REQUESTED'))
    return 'changes-pending'
  return 'unassigned'
}
