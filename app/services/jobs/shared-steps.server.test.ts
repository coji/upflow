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
vi.mock('~/app/services/pr-data/mutations.server', () => ({
  upsertAnalyzedData: mocks.upsertAnalyzedData,
}))
vi.mock('~/app/services/pr-data/queries.server', () => ({
  getPullRequestReport: vi.fn(),
}))
vi.mock('~/app/services/pr-analysis/export-spreadsheet.server', () => ({
  exportPulls: vi.fn(),
}))
vi.mock('~/app/services/cache.server', () => ({
  clearOrgCache: vi.fn(),
}))

const { analyzeAndFinalizeSteps, triggerClassifyStep } =
  await import('./shared-steps.server')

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

const repo = (
  id: string,
  owner: string,
  name: string,
  releaseStreams: {
    id: string
    name: string
    detectionMethod: 'branch' | 'tags'
    detectionKey: string
    pathFilter: string | null
  }[] = [],
) => ({ id, owner, repo: name, releaseStreams }) as never

describe('analyzeAndFinalizeSteps', () => {
  beforeEach(() => {
    mocks.runAnalyzeInWorker.mockReset()
    mocks.upsertAnalyzedData.mockReset()
    mocks.runAnalyzeInWorker.mockImplementation(
      async ({ repositoryId }: { repositoryId: string }) => ({
        pulls: [{ repositoryId, number: 1 }],
        reviews: [],
        reviewers: [],
        releaseStreams: [],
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
      'analyze:v2:owner-a/same-name',
      'analyze:v2:owner-b/same-name',
    ])
    expect(mocks.runAnalyzeInWorker).toHaveBeenCalledTimes(2)
    expect(pullCount).toBe(2)
    const upserted = mocks.upsertAnalyzedData.mock.calls[0][1].pulls.map(
      (p: { repositoryId: string }) => p.repositoryId,
    )
    expect(upserted).toEqual(['repo-a', 'repo-b'])
  })
})

describe('analyzeAndFinalizeSteps release detection', () => {
  beforeEach(() => {
    mocks.runAnalyzeInWorker.mockReset()
    mocks.upsertAnalyzedData.mockReset()
    mocks.runAnalyzeInWorker.mockResolvedValue({
      pulls: [],
      reviews: [],
      reviewers: [],
      releaseStreams: [],
      botUsers: [],
    })
  })

  const organization = (repositories: never[]) => ({
    organizationSetting: {
      releaseDetectionMethod: 'branch' as const,
      releaseDetectionKey: 'production',
    },
    botLogins: [],
    repositories,
  })

  test('passes every release stream of the repository to the analysis', async () => {
    const { step } = createStep()

    await analyzeAndFinalizeSteps(
      step,
      'org-1' as OrganizationId,
      organization([
        repo('repo-a', 'owner', 'mono', [
          {
            id: 's-api',
            name: 'api',
            detectionMethod: 'tags',
            detectionKey: '^api/',
            pathFilter: 'api/**',
          },
          {
            id: 's-app',
            name: 'app',
            detectionMethod: 'tags',
            detectionKey: '^release/app/',
            pathFilter: 'app/**',
          },
        ]),
      ]),
      null,
      { steps: { upsert: false, export: false } },
    )

    expect(mocks.runAnalyzeInWorker).toHaveBeenCalledWith(
      expect.objectContaining({
        repositoryId: 'repo-a',
        releaseStreams: [
          {
            id: 's-api',
            detectionMethod: 'tags',
            detectionKey: '^api/',
            pathFilter: 'api/**',
          },
          {
            id: 's-app',
            detectionMethod: 'tags',
            detectionKey: '^release/app/',
            pathFilter: 'app/**',
          },
        ],
      }),
      expect.anything(),
    )
  })

  test('falls back to a catch-all stream from the organization setting when a repository has no stream', async () => {
    const { step } = createStep()

    await analyzeAndFinalizeSteps(
      step,
      'org-1' as OrganizationId,
      organization([repo('repo-a', 'owner', 'plain')]),
      null,
      { steps: { upsert: false, export: false } },
    )

    expect(mocks.runAnalyzeInWorker).toHaveBeenCalledWith(
      expect.objectContaining({
        releaseStreams: [
          {
            id: null,
            detectionMethod: 'branch',
            detectionKey: 'production',
            pathFilter: null,
          },
        ],
      }),
      expect.anything(),
    )
  })
})

describe('triggerClassifyStep', () => {
  const orgId = 'org-1' as OrganizationId

  test('triggers classify for the org with a per-org concurrency key', async () => {
    const { step, names } = createStep()
    const triggerClassify = vi.fn().mockResolvedValue(undefined)

    await triggerClassifyStep(step, orgId, triggerClassify)

    expect(names).toEqual(['trigger-classify'])
    expect(triggerClassify).toHaveBeenCalledWith(
      { organizationId: orgId, force: false },
      {
        concurrencyKey: `classify:${orgId}`,
        labels: { organizationId: orgId },
      },
    )
  })

  test('a failed trigger is logged and does not fail the step', async () => {
    const { step } = createStep()
    const warn = vi.fn()
    step.log.warn = warn
    const triggerClassify = vi.fn().mockRejectedValue(new Error('boom'))

    await expect(
      triggerClassifyStep(step, orgId, triggerClassify),
    ).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledWith('Failed to trigger classify: boom')
  })
})
