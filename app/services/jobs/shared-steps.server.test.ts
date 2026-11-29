import type { StepContext } from '@coji/durably'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { OrganizationId } from '~/app/types/organization'

const mocks = vi.hoisted(() => ({
  runAnalyzeInWorker: vi.fn(),
  upsertAnalyzedData: vi.fn(),
}))

vi.mock('./run-in-worker', () => ({
  runAnalyzeInWorker: mocks.runAnalyzeInWorker,
}))
vi.mock('~/batch/db', () => ({
  upsertAnalyzedData: mocks.upsertAnalyzedData,
  getPullRequestReport: vi.fn(),
}))
vi.mock('~/batch/bizlogic/export-spreadsheet', () => ({
  exportPulls: vi.fn(),
}))
vi.mock('~/app/services/cache.server', () => ({
  clearOrgCache: vi.fn(),
}))

const { analyzeAndFinalizeSteps } = await import('./shared-steps.server')

/** durably と同じく、完了済みのステップ名なら fn を呼ばずに前の出力を返す */
function createStep() {
  const completed = new Map<string, unknown>()
  const names: string[] = []
  const step = {
    run: async (name: string, fn: () => Promise<unknown>) => {
      names.push(name)
      if (completed.has(name)) return completed.get(name)
      const output = await fn()
      completed.set(name, output)
      return output
    },
    progress: () => {},
    log: { info: () => {}, warn: () => {}, error: () => {} },
  } as unknown as StepContext
  return { step, names }
}

const repo = (id: string, owner: string, name: string) =>
  ({ id, owner, repo: name }) as never

describe('analyzeAndFinalizeSteps', () => {
  beforeEach(() => {
    mocks.runAnalyzeInWorker.mockReset()
    mocks.upsertAnalyzedData.mockReset()
    mocks.runAnalyzeInWorker.mockImplementation(
      async ({ repositoryId }: { repositoryId: string }) => ({
        pulls: [{ repositoryId, number: 1 }],
        reviews: [],
        reviewers: [],
        botUsers: [],
      }),
    )
  })

  test('analyzes and upserts every repository when two owners share a repo name', async () => {
    const { step, names } = createStep()

    const { pullCount } = await analyzeAndFinalizeSteps(
      step,
      'org-1' as OrganizationId,
      {
        organizationSetting: {
          releaseDetectionMethod: 'branch',
          releaseDetectionKey: 'main',
        },
        botLogins: [],
        repositories: [
          repo('repo-a', 'owner-a', 'same-name'),
          repo('repo-b', 'owner-b', 'same-name'),
        ],
      },
      null,
    )

    expect(names.filter((n) => n.startsWith('analyze:'))).toEqual([
      'analyze:owner-a/same-name',
      'analyze:owner-b/same-name',
    ])
    expect(mocks.runAnalyzeInWorker).toHaveBeenCalledTimes(2)
    expect(pullCount).toBe(2)
    const upserted = mocks.upsertAnalyzedData.mock.calls[0][1].pulls.map(
      (p: { repositoryId: string }) => p.repositoryId,
    )
    expect(upserted).toEqual(['repo-a', 'repo-b'])
  })
})
