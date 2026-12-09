import { describe, expect, test } from 'vitest'
import { DEFAULT_PERSONAL_LIMIT, aggregateTeamStacks } from './aggregate-stacks'

function makePR(
  overrides: Partial<{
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
  }> = {},
) {
  return {
    author: 'alice',
    authorDisplayName: null,
    number: 1,
    repositoryId: 'repo-1',
    repo: 'my-repo',
    title: 'PR title',
    url: 'https://github.com/org/repo/pull/1',
    pullRequestCreatedAt: '2026-03-01T00:00:00Z',
    complexity: null,
    isDraft: 0,
    ...overrides,
  }
}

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
    repo: string
    title: string
    url: string
    author: string
    pullRequestCreatedAt: string
    complexity: string | null
    isDraft: number
    prInSelectedTeam: boolean
    prTeamNames: string[]
  }> = {},
) {
  return {
    reviewer: 'bob',
    reviewerDisplayName: null,
    number: 1,
    repositoryId: 'repo-1',
    repo: 'my-repo',
    title: 'PR title',
    url: 'https://github.com/org/repo/pull/1',
    author: 'alice',
    pullRequestCreatedAt: '2026-03-01T00:00:00Z',
    complexity: null,
    isDraft: 0,
    prInSelectedTeam: true,
    prTeamNames: [],
    ...overrides,
  }
}

describe('aggregateTeamStacks', () => {
  test('empty data returns empty stacks', () => {
    const result = aggregateTeamStacks({ openPRs: [], pendingReviews: [] })
    expect(result).toEqual({
      authorStacks: [],
      reviewerStacks: [],
      outsideReviewerStacks: [],
      unassignedPRs: [],
      approvedAwaitingMergePRs: [],
      changesPendingPRs: [],
      personalLimit: DEFAULT_PERSONAL_LIMIT,
    })
  })

  test('groups open PRs by author', () => {
    const openPRs = [
      makePR({ author: 'alice', number: 1 }),
      makePR({ author: 'alice', number: 2 }),
      makePR({ author: 'bob', number: 3 }),
    ]
    const result = aggregateTeamStacks({ openPRs, pendingReviews: [] })

    expect(result.authorStacks).toHaveLength(2)
    const alice = result.authorStacks.find((s) => s.login === 'alice')
    const bob = result.authorStacks.find((s) => s.login === 'bob')
    expect(alice?.prs).toHaveLength(2)
    expect(bob?.prs).toHaveLength(1)
  })

  test('passes through isDraft from DB rows (1 → true, 0 → false)', () => {
    const openPRs = [
      makePR({ author: 'alice', number: 1, isDraft: 1 }),
      makePR({ author: 'alice', number: 2, isDraft: 0 }),
    ]
    const pendingReviews = [
      makeReview({ reviewer: 'bob', number: 1, isDraft: 1 }),
    ]
    const result = aggregateTeamStacks({ openPRs, pendingReviews })

    const alice = result.authorStacks.find((s) => s.login === 'alice')
    expect(alice?.prs.find((p) => p.number === 1)?.isDraft).toBe(true)
    expect(alice?.prs.find((p) => p.number === 2)?.isDraft).toBe(false)
    const bob = result.reviewerStacks.find((s) => s.login === 'bob')
    expect(bob?.prs.find((p) => p.number === 1)?.isDraft).toBe(true)
  })

  test('author stacks sorted by PR count descending', () => {
    const openPRs = [
      makePR({ author: 'bob', number: 1 }),
      makePR({ author: 'alice', number: 2 }),
      makePR({ author: 'alice', number: 3 }),
      makePR({ author: 'alice', number: 4 }),
    ]
    const result = aggregateTeamStacks({ openPRs, pendingReviews: [] })
    expect(result.authorStacks[0].login).toBe('alice')
    expect(result.authorStacks[1].login).toBe('bob')
  })

  test('uses authorDisplayName when available, falls back to login', () => {
    const openPRs = [
      makePR({ author: 'alice', authorDisplayName: 'Alice Smith' }),
      makePR({ author: 'bob', authorDisplayName: null, number: 2 }),
    ]
    const result = aggregateTeamStacks({ openPRs, pendingReviews: [] })
    const alice = result.authorStacks.find((s) => s.login === 'alice')
    const bob = result.authorStacks.find((s) => s.login === 'bob')
    expect(alice?.displayName).toBe('Alice Smith')
    expect(bob?.displayName).toBe('bob')
  })

  test('groups pending reviews by reviewer', () => {
    const pendingReviews = [
      makeReview({ reviewer: 'bob', number: 1 }),
      makeReview({ reviewer: 'bob', number: 2 }),
      makeReview({ reviewer: 'carol', number: 3 }),
    ]
    const result = aggregateTeamStacks({ openPRs: [], pendingReviews })

    expect(result.reviewerStacks).toHaveLength(2)
    const bob = result.reviewerStacks.find((s) => s.login === 'bob')
    const carol = result.reviewerStacks.find((s) => s.login === 'carol')
    expect(bob?.prs).toHaveLength(2)
    expect(carol?.prs).toHaveLength(1)
  })

  test("stacks only requests on the selected team's PRs when the team has no people", () => {
    const pendingReviews = [
      makeReview({ reviewer: 'bob', number: 1 }),
      makeReview({ reviewer: 'bob', number: 2, prInSelectedTeam: false }),
      makeReview({ reviewer: 'carol', number: 3, prInSelectedTeam: false }),
    ]
    const result = aggregateTeamStacks({ openPRs: [], pendingReviews })

    expect(
      result.reviewerStacks.map((s) => [s.login, s.prs.map((p) => p.number)]),
    ).toEqual([['bob', [1]]])
    expect(result.outsideReviewerStacks).toEqual([])
  })

  test('deduplicates reviewer entries for the same PR', () => {
    const pendingReviews = [
      makeReview({ reviewer: 'bob', number: 1, repositoryId: 'repo-1' }),
      makeReview({ reviewer: 'bob', number: 1, repositoryId: 'repo-1' }),
    ]
    const result = aggregateTeamStacks({ openPRs: [], pendingReviews })
    const bob = result.reviewerStacks.find((s) => s.login === 'bob')
    expect(bob?.prs).toHaveLength(1)
  })

  test('marks PRs with reviewers in author stacks', () => {
    const openPRs = [
      makePR({ author: 'alice', number: 1 }),
      makePR({ author: 'alice', number: 2 }),
    ]
    const pendingReviews = [makeReview({ reviewer: 'bob', number: 1 })]
    const result = aggregateTeamStacks({ openPRs, pendingReviews })

    const alice = result.authorStacks[0]
    const pr1 = alice.prs.find((p) => p.number === 1)
    const pr2 = alice.prs.find((p) => p.number === 2)
    expect(pr1?.reviewStatus).toBe('in-review')
    expect(pr2?.reviewStatus).toBe('unassigned')
  })

  test('collects multiple reviewers for same PR', () => {
    const openPRs = [makePR({ author: 'alice', number: 1 })]
    const pendingReviews = [
      makeReview({ reviewer: 'bob', number: 1 }),
      makeReview({ reviewer: 'carol', number: 1 }),
    ]
    const result = aggregateTeamStacks({ openPRs, pendingReviews })

    const pr = result.authorStacks[0].prs[0]
    expect(pr.reviewStatus).toBe('in-review')
  })

  describe('author self-review edge cases', () => {
    test('author self-comment only → treated as unassigned', () => {
      const openPRs = [makePR({ author: 'alice', number: 1 })]
      const reviewHistory = [
        makeReviewHistory({
          reviewer: 'alice',
          state: 'COMMENTED',
          submittedAt: '2026-03-02T00:00:00Z',
        }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })

      expect(result.unassignedPRs).toHaveLength(1)
      expect(result.unassignedPRs[0].reviewStatus).toBe('unassigned')
      expect(result.changesPendingPRs).toHaveLength(0)
    })
  })

  describe('review status buckets', () => {
    test('author self-comment + other reviewer → uses other reviewer state', () => {
      const openPRs = [makePR({ author: 'alice', number: 1 })]
      const reviewHistory = [
        makeReviewHistory({
          reviewer: 'alice',
          state: 'COMMENTED',
          submittedAt: '2026-03-02T00:00:00Z',
        }),
        makeReviewHistory({
          reviewer: 'bob',
          state: 'CHANGES_REQUESTED',
          submittedAt: '2026-03-03T00:00:00Z',
        }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })

      expect(result.changesPendingPRs).toHaveLength(1)
      expect(result.unassignedPRs).toHaveLength(0)
    })

    test('truly unassigned → unassignedPRs', () => {
      const openPRs = [makePR({ number: 1 })]
      const result = aggregateTeamStacks({ openPRs, pendingReviews: [] })

      expect(result.unassignedPRs).toHaveLength(1)
      expect(result.unassignedPRs[0].reviewStatus).toBe('unassigned')
      expect(result.approvedAwaitingMergePRs).toHaveLength(0)
      expect(result.changesPendingPRs).toHaveLength(0)
    })

    test('approved with no current reviewer → approvedAwaitingMergePRs', () => {
      const openPRs = [makePR({ number: 1 })]
      const reviewHistory = [
        makeReviewHistory({ reviewer: 'bob', state: 'APPROVED' }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })

      expect(result.approvedAwaitingMergePRs).toHaveLength(1)
      expect(result.approvedAwaitingMergePRs[0].reviewStatus).toBe(
        'approved-awaiting-merge',
      )
      expect(result.unassignedPRs).toHaveLength(0)
      expect(result.changesPendingPRs).toHaveLength(0)
    })

    test('changes_requested only → changesPendingPRs', () => {
      const openPRs = [makePR({ number: 1 })]
      const reviewHistory = [
        makeReviewHistory({ reviewer: 'bob', state: 'CHANGES_REQUESTED' }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })

      expect(result.changesPendingPRs).toHaveLength(1)
      expect(result.changesPendingPRs[0].reviewStatus).toBe('changes-pending')
      expect(result.unassignedPRs).toHaveLength(0)
      expect(result.approvedAwaitingMergePRs).toHaveLength(0)
    })

    test('commented only (no approve/changes) → unassignedPRs', () => {
      const openPRs = [makePR({ number: 1 })]
      const reviewHistory = [
        makeReviewHistory({ reviewer: 'bob', state: 'COMMENTED' }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })

      expect(result.unassignedPRs).toHaveLength(1)
      expect(result.unassignedPRs[0].reviewStatus).toBe('unassigned')
      expect(result.changesPendingPRs).toHaveLength(0)
    })

    test('approved takes priority over changes_requested', () => {
      const openPRs = [makePR({ number: 1 })]
      const reviewHistory = [
        makeReviewHistory({
          reviewer: 'bob',
          state: 'APPROVED',
          submittedAt: '2026-03-05T00:00:00Z',
        }),
        makeReviewHistory({
          reviewer: 'carol',
          state: 'CHANGES_REQUESTED',
          submittedAt: '2026-03-05T00:00:00Z',
        }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })

      expect(result.approvedAwaitingMergePRs).toHaveLength(1)
      expect(result.changesPendingPRs).toHaveLength(0)
    })

    test('PRs with active review requests never appear in any bucket', () => {
      const openPRs = [makePR({ number: 1 })]
      const pendingReviews = [makeReview({ reviewer: 'bob', number: 1 })]
      const reviewHistory = [
        makeReviewHistory({ reviewer: 'carol', state: 'APPROVED' }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews,
        reviewHistory,
      })

      expect(result.unassignedPRs).toHaveLength(0)
      expect(result.approvedAwaitingMergePRs).toHaveLength(0)
      expect(result.changesPendingPRs).toHaveLength(0)
    })

    test('author stack PRs carry reviewStatus for all buckets', () => {
      const openPRs = [
        makePR({ author: 'alice', number: 1 }),
        makePR({ author: 'alice', number: 2 }),
      ]
      const reviewHistory = [
        makeReviewHistory({ number: 1, reviewer: 'bob', state: 'APPROVED' }),
      ]
      const result = aggregateTeamStacks({
        openPRs,
        pendingReviews: [],
        reviewHistory,
      })
      const alice = result.authorStacks[0]
      expect(alice.prs.find((p) => p.number === 1)?.reviewStatus).toBe(
        'approved-awaiting-merge',
      )
      expect(alice.prs.find((p) => p.number === 2)?.reviewStatus).toBe(
        'unassigned',
      )
    })
  })

  test('uses custom personalLimit', () => {
    const openPRs = [makePR({ author: 'alice', number: 1 })]
    const result = aggregateTeamStacks({
      openPRs,
      pendingReviews: [],
      personalLimit: 10,
    })
    expect(result.personalLimit).toBe(10)
  })

  test('uses DEFAULT_PERSONAL_LIMIT when not specified', () => {
    const result = aggregateTeamStacks({ openPRs: [], pendingReviews: [] })
    expect(result.personalLimit).toBe(DEFAULT_PERSONAL_LIMIT)
  })
})

describe("aggregateTeamStacks with the selected team's people", () => {
  const otherTeamPR = (overrides: Parameters<typeof makeReview>[0]) =>
    makeReview({
      prInSelectedTeam: false,
      prTeamNames: ['Team B'],
      ...overrides,
    })
  const stackSummary = (
    stacks: { login: string; prs: { number: number }[] }[],
  ) => stacks.map((s) => [s.login, s.prs.map((p) => p.number)])

  test("a team person's request on another team's PR is in their stack, marked with that team", () => {
    const result = aggregateTeamStacks({
      openPRs: [],
      pendingReviews: [
        makeReview({ reviewer: 'alice', number: 1 }),
        otherTeamPR({ reviewer: 'alice', number: 2 }),
        otherTeamPR({ reviewer: 'alice', number: 3, prTeamNames: [] }),
      ],
      teamPeople: [{ login: 'alice', role: 'member' }],
    })

    expect(stackSummary(result.reviewerStacks)).toEqual([['alice', [1, 2, 3]]])
    const marks = result.reviewerStacks[0].prs.map((p) => p.otherTeamNames)
    expect(marks).toEqual([undefined, ['Team B'], []])
    expect(result.outsideReviewerStacks).toEqual([])
  })

  test("an outside reviewer shows only the team's PRs and counts the rest", () => {
    const result = aggregateTeamStacks({
      openPRs: [],
      pendingReviews: [
        makeReview({ reviewer: 'dave', number: 1 }),
        otherTeamPR({ reviewer: 'dave', number: 5 }),
        otherTeamPR({ reviewer: 'dave', number: 6 }),
        otherTeamPR({ reviewer: 'dave', number: 6 }),
        otherTeamPR({ reviewer: 'erin', number: 7 }),
      ],
      teamPeople: [{ login: 'alice', role: 'leader' }],
    })

    expect(result.reviewerStacks).toEqual([])
    expect(
      result.outsideReviewerStacks.map((s) => [
        s.login,
        s.prs.map((p) => p.number),
        s.otherTeamCount,
      ]),
    ).toEqual([['dave', [1], 2]])
  })

  test("an observer is one of the team's people, and a login matches whatever its case", () => {
    const result = aggregateTeamStacks({
      openPRs: [],
      pendingReviews: [
        otherTeamPR({ reviewer: 'olive', number: 4 }),
        makeReview({ reviewer: 'Lee', number: 1 }),
      ],
      teamPeople: [
        { login: 'olive', role: 'observer' },
        { login: 'lee', role: 'observer' },
        { login: 'LEE', role: 'leader' },
      ],
    })

    expect(
      result.reviewerStacks.map((s) => [s.login, s.role, s.prs.length]),
    ).toEqual([
      ['olive', 'observer', 1],
      ['Lee', 'leader', 1],
    ])
    expect(result.outsideReviewerStacks).toEqual([])
  })

  test("the team's PR buckets ignore requests on other teams' PRs", () => {
    const result = aggregateTeamStacks({
      openPRs: [makePR({ author: 'alice', number: 1 })],
      pendingReviews: [otherTeamPR({ reviewer: 'alice', number: 2 })],
      teamPeople: [{ login: 'alice', role: 'member' }],
    })

    expect(result.unassignedPRs.map((p) => p.number)).toEqual([1])
  })
})
