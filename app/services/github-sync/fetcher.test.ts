import type { Octokit } from 'octokit'
import { describe, expect, test, vi } from 'vitest'
import type { ShapedTimelineItem } from './model'

const { createFetcher, isPermanentCompareError } = await import('./fetcher')
const {
  GraphQLResourceMissingError,
  paginateGraphQL,
  paginateGraphQLWithStatus,
} = await import('./graphql-pagination')
const { buildRequestedAtMap, shapeTagNode } = await import('./shape-nodes')

describe('buildRequestedAtMap', () => {
  test('returns empty map for empty items', () => {
    const result = buildRequestedAtMap([])
    expect(result.size).toBe(0)
  })

  test('extracts reviewer from ReviewRequestedEvent', () => {
    const items: ShapedTimelineItem[] = [
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
    ]
    const result = buildRequestedAtMap(items)
    expect(result.get('alice')).toBe('2024-01-01T10:00:00Z')
  })

  test('keeps the latest createdAt for the same reviewer', () => {
    const items: ShapedTimelineItem[] = [
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-02T10:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T12:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
    ]
    const result = buildRequestedAtMap(items)
    expect(result.get('alice')).toBe('2024-01-02T10:00:00Z')
  })

  test('ignores non-ReviewRequestedEvent items', () => {
    const items: ShapedTimelineItem[] = [
      {
        type: 'ReadyForReviewEvent',
        createdAt: '2024-01-01T10:00:00Z',
        actor: 'bob',
      },
      {
        type: 'MergedEvent',
        createdAt: '2024-01-02T10:00:00Z',
        actor: 'bob',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
    ]
    const result = buildRequestedAtMap(items)
    expect(result.size).toBe(1)
    expect(result.get('alice')).toBe('2024-01-01T10:00:00Z')
  })

  test('ignores ReviewRequestedEvent without reviewer', () => {
    const items: ShapedTimelineItem[] = [
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewer: null,
        reviewerType: 'User',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewerType: 'User',
      },
    ]
    const result = buildRequestedAtMap(items)
    expect(result.size).toBe(0)
  })

  test('handles multiple reviewers independently', () => {
    const items: ShapedTimelineItem[] = [
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-02T10:00:00Z',
        reviewer: 'bob',
        reviewerType: 'User',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-03T10:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
    ]
    const result = buildRequestedAtMap(items)
    expect(result.get('alice')).toBe('2024-01-03T10:00:00Z')
    expect(result.get('bob')).toBe('2024-01-02T10:00:00Z')
  })
})

describe('createFetcher.timelineItems', () => {
  test('keeps reviewerType in shaped timeline items', async () => {
    const graphql = vi.fn(async () => ({
      repository: {
        pullRequest: {
          timelineItems: {
            nodes: [
              {
                __typename: 'ReviewRequestedEvent',
                createdAt: '2024-01-01T10:00:00Z',
                requestedReviewer: {
                  __typename: 'Bot',
                  login: 'renovate',
                },
              },
              {
                __typename: 'ReviewRequestedEvent',
                createdAt: '2024-01-01T11:00:00Z',
                requestedReviewer: {
                  __typename: 'User',
                  login: 'alice',
                },
              },
              {
                __typename: 'ReviewRequestedEvent',
                createdAt: '2024-01-01T12:00:00Z',
                requestedReviewer: {
                  __typename: 'Mannequin',
                  login: 'ghost-user',
                },
              },
            ],
          },
        },
      },
    }))
    const fetcher = createFetcher({
      owner: 'test-owner',
      repo: 'test-repo',
      octokit: { graphql } as unknown as Octokit,
    })

    await expect(fetcher.timelineItems(1)).resolves.toEqual([
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T10:00:00Z',
        reviewer: 'renovate',
        reviewerType: 'Bot',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T11:00:00Z',
        reviewer: 'alice',
        reviewerType: 'User',
      },
      {
        type: 'ReviewRequestedEvent',
        createdAt: '2024-01-01T12:00:00Z',
        reviewer: 'ghost-user',
        reviewerType: 'Mannequin',
      },
    ])
  })
})

describe('shapeTagNode', () => {
  test('annotated tag: tagger.date を UTC に正規化して使う', () => {
    const result = shapeTagNode({
      name: 'v1.0.0',
      target: {
        __typename: 'Tag',
        oid: 'tag-oid',
        tagger: { date: '2024-01-15T10:00:00+09:00' },
        target: {
          __typename: 'Commit',
          oid: 'commit-sha',
          committedDate: '2024-01-10T00:00:00Z',
        },
      },
    })

    expect(result).toEqual({
      name: 'v1.0.0',
      sha: 'commit-sha',
      committedAt: '2024-01-15T01:00:00.000Z',
    })
  })

  test('annotated tag: tagger が null なら committedDate にフォールバック', () => {
    const result = shapeTagNode({
      name: 'v1.0.0',
      target: {
        __typename: 'Tag',
        oid: 'tag-oid',
        tagger: null,
        target: {
          __typename: 'Commit',
          oid: 'commit-sha',
          committedDate: '2024-01-10T00:00:00Z',
        },
      },
    })

    expect(result).toEqual({
      name: 'v1.0.0',
      sha: 'commit-sha',
      committedAt: '2024-01-10T00:00:00.000Z',
    })
  })

  test('lightweight tag: committedDate をそのまま使う', () => {
    const result = shapeTagNode({
      name: 'v2.0.0',
      target: {
        __typename: 'Commit',
        oid: 'commit-sha',
        committedDate: '2024-02-01T00:00:00Z',
      },
    })

    expect(result).toEqual({
      name: 'v2.0.0',
      sha: 'commit-sha',
      committedAt: '2024-02-01T00:00:00Z',
    })
  })

  test('target が null なら null を返す', () => {
    expect(shapeTagNode({ name: 'v1.0.0', target: null })).toBeNull()
  })

  test('annotated tag の inner target が Commit 以外なら null を返す', () => {
    const result = shapeTagNode({
      name: 'v1.0.0',
      target: {
        __typename: 'Tag',
        oid: 'tag-oid',
        target: { __typename: 'Tree' },
      },
    })

    expect(result).toBeNull()
  })
})

describe('paginateGraphQL shouldStop', () => {
  type Node = { number: number; updatedAt: string }
  const makeGraphqlFn = (pages: Node[][]) => {
    let callIndex = 0
    return (_vars: Record<string, unknown>) => {
      const nodes = pages[callIndex++] ?? []
      return Promise.resolve({
        pullRequests: {
          nodes,
          pageInfo: {
            hasNextPage: callIndex < pages.length,
            endCursor: `cursor-${callIndex}`,
          },
        },
      })
    }
  }
  type Result = Awaited<ReturnType<ReturnType<typeof makeGraphqlFn>>>

  const extractConnection = (r: Result) => r.pullRequests
  const processNode = (n: Node) => n

  test('excludes node with updatedAt equal to stopBefore', async () => {
    const stopBefore = '2026-04-01T00:00:00Z'
    const pages: Node[][] = [
      [
        { number: 3, updatedAt: '2026-04-02T00:00:00Z' },
        { number: 2, updatedAt: '2026-04-01T00:00:00Z' },
        { number: 1, updatedAt: '2026-03-31T00:00:00Z' },
      ],
    ]
    const result = await paginateGraphQL(
      makeGraphqlFn(pages),
      extractConnection,
      processNode,
      { shouldStop: (node) => node.updatedAt <= stopBefore },
    )
    expect(result).toEqual([{ number: 3, updatedAt: '2026-04-02T00:00:00Z' }])
  })

  test('includes nodes newer than stopBefore', async () => {
    const stopBefore = '2026-04-01T00:00:00Z'
    const pages: Node[][] = [
      [
        { number: 5, updatedAt: '2026-04-03T00:00:00Z' },
        { number: 4, updatedAt: '2026-04-02T00:00:00Z' },
        { number: 3, updatedAt: '2026-03-31T00:00:00Z' },
      ],
    ]
    const result = await paginateGraphQL(
      makeGraphqlFn(pages),
      extractConnection,
      processNode,
      { shouldStop: (node) => node.updatedAt <= stopBefore },
    )
    expect(result).toEqual([
      { number: 5, updatedAt: '2026-04-03T00:00:00Z' },
      { number: 4, updatedAt: '2026-04-02T00:00:00Z' },
    ])
  })

  type RepoResult = {
    repository: {
      nodes: unknown[]
      pageInfo: { hasNextPage: boolean; endCursor: string | null }
    } | null
  }
  const extractRepoConnection = (r: RepoResult) => r.repository
  const isRepoMissing = (r: RepoResult) => r?.repository == null

  test('throws GraphQLResourceMissingError when isResourceMissing returns true', async () => {
    const graphqlFn = vi.fn(() => Promise.resolve({ repository: null }))
    await expect(
      paginateGraphQL(graphqlFn, extractRepoConnection, (n: unknown) => n, {
        minPageSize: 10,
        label: 'test(owner/repo)',
        isResourceMissing: isRepoMissing,
      }),
    ).rejects.toBeInstanceOf(GraphQLResourceMissingError)
    expect(graphqlFn).toHaveBeenCalledTimes(1)
  })

  test('throws GraphQLResourceMissingError including label/cursor', async () => {
    const graphqlFn = () => Promise.resolve({ repository: null })
    await expect(
      paginateGraphQL(graphqlFn, extractRepoConnection, (n: unknown) => n, {
        label: 'pullrequestList(acme/ghost)',
        isResourceMissing: isRepoMissing,
      }),
    ).rejects.toThrow(/pullrequestList\(acme\/ghost\)/)
  })

  test('returns all nodes when shouldStop is not provided', async () => {
    const pages: Node[][] = [
      [
        { number: 1, updatedAt: '2026-04-01T00:00:00Z' },
        { number: 2, updatedAt: '2026-03-01T00:00:00Z' },
      ],
    ]
    const result = await paginateGraphQL(
      makeGraphqlFn(pages),
      extractConnection,
      processNode,
    )
    expect(result).toEqual([
      { number: 1, updatedAt: '2026-04-01T00:00:00Z' },
      { number: 2, updatedAt: '2026-03-01T00:00:00Z' },
    ])
  })
})

describe('paginateGraphQLWithStatus completeness', () => {
  type Node = { number: number }
  type Result = {
    repository: {
      pullRequests: {
        nodes: (Node | null)[]
        pageInfo: { hasNextPage: boolean; endCursor: string | null }
      }
    }
  }
  const page = (nodes: (Node | null)[]): Result => ({
    repository: {
      pullRequests: {
        nodes,
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    },
  })
  // What octokit throws for a GraphQL response with both data and errors.
  const partialError = (data: Result) =>
    Object.assign(new Error('partial'), {
      data,
      errors: [{ message: 'Something went wrong' }],
    })
  const extract = (r: Result) => r.repository.pullRequests
  const options = { minPageSize: 10, label: 'test' }

  test('complete when every node came back', async () => {
    const result = await paginateGraphQLWithStatus(
      () => Promise.resolve(page([{ number: 1 }, { number: 2 }])),
      extract,
      (n: Node) => n,
      options,
    )
    expect(result).toEqual({
      items: [{ number: 1 }, { number: 2 }],
      complete: true,
    })
  })

  test('reads a partial-error page again, and is complete if the second read is', async () => {
    const graphqlFn = vi
      .fn<() => Promise<Result>>()
      .mockRejectedValueOnce(partialError(page([{ number: 2 }, null])))
      .mockResolvedValueOnce(page([{ number: 2 }, { number: 1 }]))
    const result = await paginateGraphQLWithStatus(
      graphqlFn,
      extract,
      (n: Node) => n,
      options,
    )
    expect(graphqlFn).toHaveBeenCalledTimes(2)
    expect(result).toEqual({
      items: [{ number: 2 }, { number: 1 }],
      complete: true,
    })
  })

  test('incomplete when the page is partial twice: the null node is skipped', async () => {
    const graphqlFn = vi
      .fn<() => Promise<Result>>()
      .mockRejectedValue(partialError(page([{ number: 2 }, null])))
    const result = await paginateGraphQLWithStatus(
      graphqlFn,
      extract,
      (n: Node) => n,
      options,
    )
    expect(graphqlFn).toHaveBeenCalledTimes(2)
    expect(result).toEqual({ items: [{ number: 2 }], complete: false })
  })

  test('incomplete when a node is null without an error', async () => {
    const result = await paginateGraphQLWithStatus(
      () => Promise.resolve(page([{ number: 2 }, null])),
      extract,
      (n: Node) => n,
      options,
    )
    expect(result.complete).toBe(false)
  })
})

describe('compareCommits', () => {
  const page = (shas: string[], total: number) => ({
    data: { total_commits: total, commits: shas.map((sha) => ({ sha })) },
  })
  const makeFetcher = (compare: ReturnType<typeof vi.fn>) =>
    createFetcher({
      owner: 'acme',
      repo: 'mono',
      octokit: {
        graphql: vi.fn(),
        rest: { repos: { compareCommitsWithBasehead: compare } },
      } as unknown as Octokit,
    })

  test('reads every page of the range', async () => {
    const first = Array.from({ length: 100 }, (_, i) => `c${i}`)
    const compare = vi
      .fn()
      .mockResolvedValueOnce(page(first, 102))
      .mockResolvedValueOnce(page(['c100', 'c101'], 102))

    await expect(
      makeFetcher(compare).compareCommits('a', 'b'),
    ).resolves.toEqual([...first, 'c100', 'c101'])
    expect(compare).toHaveBeenNthCalledWith(2, {
      owner: 'acme',
      repo: 'mono',
      basehead: 'a...b',
      per_page: 100,
      page: 2,
    })
  })

  test('marks a too-large range unusable without reading further', async () => {
    const compare = vi.fn().mockResolvedValue(page(['c0'], 6000))

    await expect(makeFetcher(compare).compareCommits('a', 'b')).resolves.toBe(
      'unusable',
    )
    expect(compare).toHaveBeenCalledTimes(1)
  })
})

describe('isPermanentCompareError', () => {
  test('treats 404 and 422 as permanent and everything else as retryable', () => {
    expect(isPermanentCompareError({ status: 404 })).toBe(true)
    expect(isPermanentCompareError({ status: 422 })).toBe(true)
    expect(isPermanentCompareError({ status: 500 })).toBe(false)
    expect(isPermanentCompareError(new Error('timeout'))).toBe(false)
    expect(isPermanentCompareError(null)).toBe(false)
  })
})
