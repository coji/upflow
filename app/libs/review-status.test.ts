import { describe, expect, test } from 'vitest'
import { buildPRReviewerStatesMap } from './review-status'

function makeReviewHistory(
  overrides: Partial<{
    number: number
    repositoryId: string
    reviewer: string
    reviewerDisplayName: string | null
    state: string
    submittedAt: string
  }> = {},
) {
  return {
    number: 1,
    repositoryId: 'repo-1',
    reviewer: 'bob',
    reviewerDisplayName: null,
    state: 'APPROVED',
    submittedAt: '2026-03-02T00:00:00Z',
    ...overrides,
  }
}

function makeReview(
  overrides: Partial<{
    reviewer: string
    reviewerDisplayName: string | null
    number: number
    repositoryId: string
  }> = {},
) {
  return {
    reviewer: 'bob',
    reviewerDisplayName: null,
    number: 1,
    repositoryId: 'repo-1',
    ...overrides,
  }
}

describe('buildPRReviewerStatesMap', () => {
  const prKey = 'repo-1:1'

  test('attaches latest state per reviewer from review history', () => {
    const pendingReviews = [makeReview({ reviewer: 'bob', number: 1 })]
    const reviewHistory = [
      makeReviewHistory({
        reviewer: 'bob',
        state: 'COMMENTED',
        submittedAt: '2026-03-02T00:00:00Z',
      }),
      makeReviewHistory({
        reviewer: 'bob',
        state: 'APPROVED',
        submittedAt: '2026-03-05T00:00:00Z',
      }),
    ]
    const map = buildPRReviewerStatesMap(reviewHistory, pendingReviews)
    const states = map.get(prKey)
    expect(states).toHaveLength(1)
    expect(states?.[0]).toMatchObject({
      login: 'bob',
      state: 'APPROVED',
      submittedAt: '2026-03-05T00:00:00Z',
    })
  })

  test('REQUESTED reviewer (no submitted review) appears without submittedAt', () => {
    const pendingReviews = [makeReview({ reviewer: 'carol', number: 1 })]
    const map = buildPRReviewerStatesMap([], pendingReviews)
    expect(map.get(prKey)).toEqual([
      {
        login: 'carol',
        displayName: 'carol',
        state: 'REQUESTED',
      },
    ])
  })

  test('reviewer with submitted review overrides REQUESTED from pending list', () => {
    const pendingReviews = [makeReview({ reviewer: 'bob', number: 1 })]
    const reviewHistory = [
      makeReviewHistory({
        reviewer: 'bob',
        state: 'CHANGES_REQUESTED',
        submittedAt: '2026-03-03T00:00:00Z',
      }),
    ]
    const map = buildPRReviewerStatesMap(reviewHistory, pendingReviews)
    const states = map.get(prKey)
    expect(states).toHaveLength(1)
    expect(states?.[0].state).toBe('CHANGES_REQUESTED')
  })

  test('multiple reviewers sorted by state priority', () => {
    const pendingReviews = [makeReview({ reviewer: 'dave', number: 1 })]
    const reviewHistory = [
      makeReviewHistory({
        reviewer: 'bob',
        state: 'APPROVED',
        submittedAt: '2026-03-05T00:00:00Z',
      }),
      makeReviewHistory({
        reviewer: 'carol',
        state: 'COMMENTED',
        submittedAt: '2026-03-05T00:00:00Z',
      }),
      makeReviewHistory({
        reviewer: 'ellen',
        state: 'CHANGES_REQUESTED',
        submittedAt: '2026-03-05T00:00:00Z',
      }),
    ]
    const map = buildPRReviewerStatesMap(reviewHistory, pendingReviews)
    const states = map.get(prKey)?.map((r) => r.state)
    expect(states).toEqual([
      'APPROVED',
      'CHANGES_REQUESTED',
      'COMMENTED',
      'REQUESTED',
    ])
  })

  test('DISMISSED / PENDING review states are filtered out', () => {
    const reviewHistory = [
      makeReviewHistory({ reviewer: 'bob', state: 'DISMISSED' }),
      makeReviewHistory({ reviewer: 'carol', state: 'PENDING' }),
    ]
    const map = buildPRReviewerStatesMap(reviewHistory, [])
    expect(map.get(prKey)).toBeUndefined()
  })

  test('approved bucket still derives from review history', () => {
    const reviewHistory = [
      makeReviewHistory({
        reviewer: 'bob',
        state: 'APPROVED',
        submittedAt: '2026-03-05T00:00:00Z',
      }),
    ]
    const map = buildPRReviewerStatesMap(reviewHistory, [])
    expect(map.get(prKey)?.[0].state).toBe('APPROVED')
  })

  test('case-insensitive reviewer matching', () => {
    const pendingReviews = [makeReview({ reviewer: 'Bob', number: 1 })]
    const reviewHistory = [
      makeReviewHistory({
        reviewer: 'bob',
        state: 'APPROVED',
        submittedAt: '2026-03-05T00:00:00Z',
      }),
    ]
    const map = buildPRReviewerStatesMap(reviewHistory, pendingReviews)
    const states = map.get(prKey)
    expect(states).toHaveLength(1)
    expect(states?.[0].state).toBe('APPROVED')
  })
})
