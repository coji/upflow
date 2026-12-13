import { describe, expect, test } from 'vitest'
import type { ShapedGitHubPullRequest, ShapedGitHubTag } from '../model'
import {
  createPathMatcher,
  expandAnalysisTargets,
  listMissingTagRanges,
  parsePathFilter,
  prepareReleaseStreams,
  type ReleaseStreamConfig,
  resolvePullRequestRelease,
} from '../release-streams'
import type { TagRangeCommits } from '../types'

const pr = (
  number: number,
  overrides: Partial<ShapedGitHubPullRequest> = {},
): ShapedGitHubPullRequest => ({
  id: number,
  organization: 'acme',
  repo: 'mono',
  number,
  state: 'closed',
  title: `PR ${number}`,
  body: null,
  url: `https://github.com/acme/mono/pull/${number}`,
  author: 'alice',
  authorIsBot: false,
  assignees: [],
  reviewers: [],
  draft: false,
  sourceBranch: `feature-${number}`,
  targetBranch: 'main',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  mergedAt: '2026-12-01T10:00:00Z',
  closedAt: '2026-12-01T10:00:00Z',
  mergeCommitSha: `sha-${number}`,
  additions: 1,
  deletions: 0,
  changedFiles: 1,
  files: [],
  ...overrides,
})

const files = (...paths: string[]) =>
  paths.map((path) => ({ path, additions: 1, deletions: 0 }))

const tag = (name: string, committedAt: string): ShapedGitHubTag => ({
  name,
  sha: name,
  committedAt,
})

const loaders = (
  tags: ShapedGitHubTag[],
  ranges: Map<string, TagRangeCommits> = new Map(),
) => {
  let calls = 0
  return {
    tags: async () => {
      calls++
      return tags
    },
    tagRanges: async () => ranges,
    calls: () => calls,
  }
}

const apiStream: ReleaseStreamConfig = {
  id: 's-api',
  detectionMethod: 'tags',
  detectionKey: '^api/',
  pathFilter: 'api/**',
}
const appStream: ReleaseStreamConfig = {
  id: 's-app',
  detectionMethod: 'tags',
  detectionKey: '^release/app/',
  pathFilter: 'app/**\nshared/**',
}

describe('parsePathFilter / createPathMatcher', () => {
  test('splits by newline and comma and drops blanks', () => {
    expect(parsePathFilter(' app/** ,\n\nshared/**\n')).toEqual([
      'app/**',
      'shared/**',
    ])
    expect(parsePathFilter(null)).toEqual([])
    expect(parsePathFilter('  ')).toEqual([])
  })

  test('returns null (catch-all) for an empty filter', () => {
    expect(createPathMatcher(null)).toBeNull()
    expect(createPathMatcher('')).toBeNull()
  })

  test('matches any of the globs, including dot files', () => {
    const matches = createPathMatcher('app/**, web/*.ts')
    expect(matches?.('app/src/.env.example')).toBe(true)
    expect(matches?.('web/index.ts')).toBe(true)
    expect(matches?.('web/nested/index.ts')).toBe(false)
    expect(matches?.('api/main.go')).toBe(false)
  })
})

describe('resolvePullRequestRelease', () => {
  const tags = [
    tag('api/202612011900', '2026-12-01T19:00:00Z'),
    tag('release/app/1.0.0+1', '2026-12-03T09:00:00Z'),
  ]

  test('assigns a PR to the streams whose path filter matches its files', async () => {
    const pulls = [
      pr(1, { files: files('api/main.go') }),
      pr(2, { files: files('app/screen.tsx') }),
      pr(3, { files: files('shared/util.ts', 'api/handler.go') }),
    ]
    const plan = await prepareReleaseStreams(
      [apiStream, appStream],
      pulls,
      loaders(tags),
    )

    expect(resolvePullRequestRelease(plan, pulls[0])).toEqual({
      releasedAt: '2026-12-01T19:00:00Z',
      streams: [
        { releaseStreamId: 's-api', releasedAt: '2026-12-01T19:00:00Z' },
      ],
    })
    expect(resolvePullRequestRelease(plan, pulls[1])).toEqual({
      releasedAt: '2026-12-03T09:00:00Z',
      streams: [
        { releaseStreamId: 's-app', releasedAt: '2026-12-03T09:00:00Z' },
      ],
    })
    expect(resolvePullRequestRelease(plan, pulls[2])).toEqual({
      releasedAt: '2026-12-01T19:00:00Z',
      streams: [
        { releaseStreamId: 's-api', releasedAt: '2026-12-01T19:00:00Z' },
        { releaseStreamId: 's-app', releasedAt: '2026-12-03T09:00:00Z' },
      ],
    })
  })

  test('leaves a PR that matches no stream unassigned', async () => {
    const pulls = [pr(1, { files: files('docs/readme.md') })]
    const plan = await prepareReleaseStreams(
      [apiStream, appStream],
      pulls,
      loaders(tags),
    )

    expect(resolvePullRequestRelease(plan, pulls[0])).toEqual({
      releasedAt: null,
      streams: [],
    })
  })

  test('a stream without a path filter receives every PR', async () => {
    const pulls = [pr(1, { files: [] })]
    const plan = await prepareReleaseStreams(
      [{ ...apiStream, pathFilter: null }],
      pulls,
      loaders(tags),
    )

    expect(resolvePullRequestRelease(plan, pulls[0]).streams).toEqual([
      { releaseStreamId: 's-api', releasedAt: '2026-12-01T19:00:00Z' },
    ])
  })

  test('keeps an unreleased stream row with null and an unmerged PR has no release', async () => {
    const pulls = [
      pr(1, { files: files('app/a.ts'), mergedAt: '2026-12-04T00:00:00Z' }),
      pr(2, { files: files('api/a.go'), mergedAt: null, state: 'open' }),
    ]
    const plan = await prepareReleaseStreams(
      [apiStream, appStream],
      pulls,
      loaders(tags),
    )

    expect(resolvePullRequestRelease(plan, pulls[0])).toEqual({
      releasedAt: null,
      streams: [{ releaseStreamId: 's-app', releasedAt: null }],
    })
    expect(resolvePullRequestRelease(plan, pulls[1])).toEqual({
      releasedAt: null,
      streams: [{ releaseStreamId: 's-api', releasedAt: null }],
    })
  })

  test('mixes branch and tag streams and writes no row for the fallback stream', async () => {
    const pulls = [
      pr(1, { targetBranch: 'main', mergedAt: '2026-12-01T10:00:00Z' }),
      pr(2, {
        sourceBranch: 'main',
        targetBranch: 'production',
        mergedAt: '2026-12-02T00:00:00Z',
      }),
    ]
    const plan = await prepareReleaseStreams(
      [
        {
          id: null,
          detectionMethod: 'branch',
          detectionKey: 'production',
          pathFilter: null,
        },
        { ...apiStream, pathFilter: null },
      ],
      pulls,
      loaders(tags),
    )

    expect(resolvePullRequestRelease(plan, pulls[0])).toEqual({
      releasedAt: '2026-12-01T19:00:00Z',
      streams: [
        { releaseStreamId: 's-api', releasedAt: '2026-12-01T19:00:00Z' },
      ],
    })
  })

  test('loads tags only once for several tag streams', async () => {
    const tagLoaders = loaders(tags)
    await prepareReleaseStreams([apiStream, appStream], [], tagLoaders)
    expect(tagLoaders.calls()).toBe(1)
  })
})

describe('expandAnalysisTargets', () => {
  test('returns the filter as is when analysing everything', async () => {
    const plan = await prepareReleaseStreams([apiStream], [], loaders([]))
    expect(expandAnalysisTargets(plan, [], undefined, new Set([1]))).toBe(
      undefined,
    )
  })

  test('adds pending PRs only when they now have a release', async () => {
    const pulls = [
      pr(1, { files: files('api/a.go'), mergedAt: '2026-12-01T10:00:00Z' }),
      pr(2, { files: files('api/b.go'), mergedAt: '2026-12-02T10:00:00Z' }),
      pr(3, { files: files('api/c.go') }),
    ]
    const plan = await prepareReleaseStreams(
      [apiStream],
      pulls,
      loaders([tag('api/1', '2026-12-01T19:00:00Z')]),
    )

    expect(
      expandAnalysisTargets(plan, pulls, new Set([3]), new Set([1, 2])),
    ).toEqual(new Set([3, 1]))
  })

  test('re-analyses PRs released by the same branch merge', async () => {
    const pulls = [
      pr(1, { targetBranch: 'main', mergedAt: '2026-12-01T10:00:00Z' }),
      pr(2, {
        sourceBranch: 'main',
        targetBranch: 'production',
        mergedAt: '2026-12-02T00:00:00Z',
      }),
    ]
    const plan = await prepareReleaseStreams(
      [
        {
          id: 's-default',
          detectionMethod: 'branch',
          detectionKey: 'production',
          pathFilter: null,
        },
      ],
      pulls,
      loaders([]),
    )

    expect(expandAnalysisTargets(plan, pulls, new Set([2]), new Set())).toEqual(
      new Set([2, 1]),
    )
  })
})

describe('listMissingTagRanges', () => {
  const allTags = [
    tag('api/1', '2026-12-01T00:00:00Z'),
    tag('api/2', '2026-12-02T00:00:00Z'),
    tag('api/3', '2026-12-03T00:00:00Z'),
    tag('release/app/1.0', '2026-12-01T12:00:00Z'),
    tag('release/app/1.1', '2026-12-04T00:00:00Z'),
  ]

  test('returns ranges of tag streams not stored yet, newest first', async () => {
    const missing = await listMissingTagRanges(
      [
        apiStream,
        appStream,
        { detectionMethod: 'branch', detectionKey: 'production' },
      ],
      allTags,
      new Set(['api/1...api/2']),
    )

    expect(missing.map((r) => `${r.base}...${r.head}`)).toEqual([
      'release/app/1.0...release/app/1.1',
      'api/2...api/3',
    ])
  })

  test('lists a range shared by two streams once', async () => {
    const missing = await listMissingTagRanges(
      [apiStream, { ...apiStream, id: 's-api-2' }],
      allTags,
      new Set(),
    )
    expect(missing).toHaveLength(2)
  })
})
