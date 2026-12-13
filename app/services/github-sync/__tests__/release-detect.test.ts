import { describe, expect, test, vi } from 'vitest'
import { logger } from '~/app/libs/logger'
import type { ShapedGitHubPullRequest } from '../model'
import {
  buildBranchReleaseLookup,
  buildTagReleaseList,
  buildTagReleaseResolver,
  findReleaseDateFromTags,
  listTagRanges,
  tagRangeKey,
} from '../release-detect'
import type { TagRangeCommits } from '../types'

const basePr: ShapedGitHubPullRequest = {
  id: 0,
  organization: 'test-org',
  repo: 'test-repo',
  number: 0,
  state: 'closed',
  title: '',
  body: null,
  url: '',
  author: 'author1',
  authorIsBot: false,
  assignees: [],
  reviewers: [],
  draft: false,
  sourceBranch: 'feature',
  targetBranch: 'main',
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
  mergedAt: '2024-01-01T00:00:00Z',
  closedAt: '2024-01-01T00:00:00Z',
  mergeCommitSha: 'abc',
  additions: null,
  deletions: null,
  changedFiles: null,
  files: [],
}

function pr(
  number: number,
  source: string,
  target: string,
  mergedAt: string,
  opts?: { state?: 'open' | 'closed'; mergedAt?: null },
): ShapedGitHubPullRequest {
  return {
    ...basePr,
    id: number,
    number,
    sourceBranch: source,
    targetBranch: target,
    mergedAt: opts?.mergedAt === null ? null : mergedAt,
    state: opts?.state ?? 'closed',
    closedAt: opts?.state === 'open' ? null : mergedAt,
  }
}

describe('buildBranchReleaseLookup', () => {
  test('空のPRリスト', () => {
    const result = buildBranchReleaseLookup([], 'main')
    expect(result.size).toBe(0)
  })

  test('直接ターゲット: feature → main', () => {
    const prs = [pr(1, 'feature/login', 'main', '2024-01-10T00:00:00Z')]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-10T00:00:00Z')
  })

  test('1-hop: feature → develop → main', () => {
    const prs = [
      pr(1, 'feature/login', 'develop', '2024-01-10T00:00:00Z'),
      pr(2, 'develop', 'main', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-20T00:00:00Z')
    expect(result.get(2)).toBe('2024-01-20T00:00:00Z')
  })

  test('多段 (2-hop): feature → develop → staging → main', () => {
    const prs = [
      pr(1, 'feature/login', 'develop', '2024-01-10T00:00:00Z'),
      pr(2, 'develop', 'staging', '2024-01-15T00:00:00Z'),
      pr(3, 'staging', 'main', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-20T00:00:00Z')
    expect(result.get(2)).toBe('2024-01-20T00:00:00Z')
    expect(result.get(3)).toBe('2024-01-20T00:00:00Z')
  })

  test('定期リリース: feature1は1回目、feature2は2回目のリリースに割り当て', () => {
    const prs = [
      pr(1, 'feature1', 'develop', '2024-01-05T00:00:00Z'),
      pr(2, 'feature2', 'develop', '2024-01-15T00:00:00Z'),
      pr(3, 'develop', 'main', '2024-01-10T00:00:00Z'),
      pr(4, 'develop', 'main', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-10T00:00:00Z')
    expect(result.get(2)).toBe('2024-01-20T00:00:00Z')
  })

  test('未リリース: リリースPRがfeatureマージより前', () => {
    const prs = [
      pr(1, 'feature', 'develop', '2024-01-15T00:00:00Z'),
      pr(2, 'develop', 'main', '2024-01-10T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBeUndefined()
  })

  test('時系列不整合: featureがリリース後にマージ → null', () => {
    const prs = [
      pr(1, 'feature', 'develop', '2024-01-25T00:00:00Z'),
      pr(2, 'develop', 'main', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBeUndefined()
  })

  test('複数パス到達: Y経由が最速パス', () => {
    const prs = [
      pr(1, 'feature', 'A', '2024-01-05T00:00:00Z'),
      pr(2, 'A', 'X', '2024-01-10T00:00:00Z'),
      pr(3, 'A', 'Y', '2024-01-11T00:00:00Z'),
      pr(4, 'X', 'B', '2024-02-01T00:00:00Z'),
      pr(5, 'Y', 'B', '2024-01-20T00:00:00Z'),
      pr(6, 'B', 'main', '2024-01-25T00:00:00Z'),
      pr(7, 'B', 'main', '2024-02-05T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-25T00:00:00Z')
  })

  test('循環防止: A → B → A → B のような循環があっても無限ループしない', () => {
    const prs = [
      pr(1, 'feature', 'A', '2024-01-05T00:00:00Z'),
      pr(2, 'A', 'B', '2024-01-10T00:00:00Z'),
      pr(3, 'B', 'A', '2024-01-15T00:00:00Z'),
      pr(4, 'A', 'B', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBeUndefined()
  })

  test('open PR は無視される', () => {
    const prs = [
      pr(1, 'feature', 'develop', '2024-01-10T00:00:00Z', {
        state: 'open',
        mergedAt: null,
      }),
      pr(2, 'develop', 'main', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBeUndefined()
  })

  test('release PR 自身の releasedAt = mergedAt', () => {
    const prs = [
      pr(1, 'feature', 'develop', '2024-01-10T00:00:00Z'),
      pr(2, 'develop', 'main', '2024-01-20T00:00:00Z'),
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(2)).toBe('2024-01-20T00:00:00Z')
  })

  test('マージ方式に依存しない（SHA を使わない）', () => {
    const prs = [
      {
        ...pr(1, 'feature', 'develop', '2024-01-10T00:00:00Z'),
        mergeCommitSha: 'squash-sha-1',
      },
      {
        ...pr(2, 'develop', 'main', '2024-01-20T00:00:00Z'),
        mergeCommitSha: 'squash-sha-2',
      },
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-20T00:00:00Z')
  })

  test('回帰: squash merge で直接ターゲット (Issue #161)', () => {
    const prs = [
      {
        ...pr(1, 'feature/login', 'main', '2024-01-10T00:00:00Z'),
        mergeCommitSha: 'squash-sha-not-in-commits',
      },
      {
        ...pr(2, 'feature/auth', 'main', '2024-01-12T00:00:00Z'),
        mergeCommitSha: null,
      },
    ]
    const result = buildBranchReleaseLookup(prs, 'main')
    expect(result.get(1)).toBe('2024-01-10T00:00:00Z')
    expect(result.get(2)).toBe('2024-01-12T00:00:00Z')
  })
})

describe('buildTagReleaseList', () => {
  test('正規表現でタグをフィルタし、committedAt 昇順で返す', async () => {
    const result = await buildTagReleaseList(
      {
        tags: async () => [
          {
            name: 'v2.0.0',
            sha: 'sha-2',
            committedAt: '2024-02-01T00:00:00Z',
          },
          {
            name: 'nightly-2024-01-15',
            sha: 'sha-nightly',
            committedAt: '2024-01-15T00:00:00Z',
          },
          {
            name: 'v1.0.0',
            sha: 'sha-1',
            committedAt: '2024-01-01T00:00:00Z',
          },
        ],
      },
      '^v\\d+\\.\\d+\\.\\d+$',
    )

    expect(result).toEqual([
      { name: 'v1.0.0', sha: 'sha-1', committedAt: '2024-01-01T00:00:00Z' },
      { name: 'v2.0.0', sha: 'sha-2', committedAt: '2024-02-01T00:00:00Z' },
    ])
  })

  test('無効な正規表現では空配列を返す', async () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {})
    const result = await buildTagReleaseList(
      {
        tags: async () => [
          { name: 'v1.0.0', sha: 'sha-1', committedAt: '2024-01-01T00:00:00Z' },
        ],
      },
      '[',
    )

    expect(result).toEqual([])
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Invalid tag regex pattern'),
    )
    errorSpy.mockRestore()
  })

  test('長すぎるパターンでは空配列を返す', async () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {})
    const result = await buildTagReleaseList(
      {
        tags: async () => [
          { name: 'v1.0.0', sha: 'sha-1', committedAt: '2024-01-01T00:00:00Z' },
        ],
      },
      'a'.repeat(201),
    )

    expect(result).toEqual([])
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Invalid tag regex pattern'),
    )
    errorSpy.mockRestore()
  })
})

describe('findReleaseDateFromTags', () => {
  const sortedTags = [
    { committedAt: '2024-01-10T00:00:00Z' },
    { committedAt: '2024-01-20T00:00:00Z' },
    { committedAt: '2024-01-30T00:00:00Z' },
  ]

  test('mergedAt 以降の最初のタグを返す', () => {
    expect(findReleaseDateFromTags('2024-01-15T00:00:00Z', sortedTags)).toBe(
      '2024-01-20T00:00:00Z',
    )
  })

  test('mergedAt 以降のタグがない場合は null を返す', () => {
    expect(
      findReleaseDateFromTags('2024-02-01T00:00:00Z', sortedTags),
    ).toBeNull()
  })

  test('mergedAt と同時刻のタグを返す', () => {
    expect(findReleaseDateFromTags('2024-01-20T00:00:00Z', sortedTags)).toBe(
      '2024-01-20T00:00:00Z',
    )
  })

  test('空のタグリストでは null を返す', () => {
    expect(findReleaseDateFromTags('2024-01-01T00:00:00Z', [])).toBeNull()
  })
})

describe('listTagRanges', () => {
  test('pairs neighbouring tags and skips tags on the same commit', () => {
    expect(
      listTagRanges([
        { name: 'v1', sha: 'a', committedAt: '2026-12-01T00:00:00Z' },
        { name: 'v1-retag', sha: 'a', committedAt: '2026-12-01T00:00:00Z' },
        { name: 'v2', sha: 'b', committedAt: '2026-12-02T00:00:00Z' },
        { name: 'v3', sha: 'c', committedAt: '2026-12-03T00:00:00Z' },
      ]),
    ).toEqual([
      { base: 'a', head: 'b' },
      { base: 'b', head: 'c' },
    ])
  })
})

describe('buildTagReleaseResolver', () => {
  // main: m1 (12/01) → branch release/1.0 cut → m2 (12/02) → branch release/1.1 cut → m3 (12/05)
  // release/1.0: fix r1 (cherry-pick, 12/03), tag 1.0+2 (12/03)
  // release/1.1: tag 1.1+1 (12/04)
  const tags = [
    { name: 'app/1.0+1', sha: 't10a', committedAt: '2026-12-01T12:00:00Z' },
    { name: 'app/1.0+2', sha: 't10b', committedAt: '2026-12-03T12:00:00Z' },
    { name: 'app/1.1+1', sha: 't11a', committedAt: '2026-12-04T12:00:00Z' },
  ]
  const ranges = new Map<string, TagRangeCommits>([
    [tagRangeKey('t10a', 't10b'), ['r1', 't10b']],
    [tagRangeKey('t10b', 't11a'), ['m2', 't11a']],
  ])
  const resolve = buildTagReleaseResolver(tags, ranges)
  const merged = (mergeCommitSha: string | null, mergedAt: string | null) => ({
    mergeCommitSha,
    mergedAt,
  })

  test('a main PR merged after the release branch was cut ships with the next version', () => {
    expect(resolve(merged('m2', '2026-12-02T00:00:00Z'))).toBe(
      '2026-12-04T12:00:00Z',
    )
  })

  test('a fix merged into the release branch ships with the tag that contains it', () => {
    expect(resolve(merged('r1', '2026-12-03T00:00:00Z'))).toBe(
      '2026-12-03T12:00:00Z',
    )
  })

  test('falls back to time for the first tag, whose range is unknown', () => {
    expect(resolve(merged('m1', '2026-12-01T00:00:00Z'))).toBe(
      '2026-12-01T12:00:00Z',
    )
  })

  test('a PR not contained in any known range after its merge is not released yet', () => {
    expect(resolve(merged('m3', '2026-12-05T00:00:00Z'))).toBeNull()
  })

  test('falls back to time for tags whose range is unknown or too large', () => {
    const partial = buildTagReleaseResolver(
      tags,
      new Map<string, TagRangeCommits>([
        [tagRangeKey('t10a', 't10b'), 'unusable'],
      ]),
    )
    expect(partial(merged('m2', '2026-12-02T00:00:00Z'))).toBe(
      '2026-12-03T12:00:00Z',
    )
  })

  test('uses time when the PR has no merge commit, and null when not merged', () => {
    expect(resolve(merged(null, '2026-12-02T00:00:00Z'))).toBeNull()
    expect(resolve(merged('m2', null))).toBeNull()
  })
})
