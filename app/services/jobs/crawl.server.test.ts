import type { StepContext } from '@coji/durably'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

// Pins what one crawl run does, step by step: the step names (durably resumes
// a run by these names, so they must never change), progress and log lines,
// what is saved, the watermark, and what is handed to the process job.

const mocks = vi.hoisted(() => ({
  getOrganization: vi.fn(),
  createFetcher: vi.fn(),
  createStore: vi.fn(),
  fetchAndSavePr: vi.fn(),
  listMissingTagRanges: vi.fn(),
  clearOrgCache: vi.fn(),
  events: [] as unknown[],
}))

vi.mock('~/app/services/pr-data/queries.server', () => ({
  getOrganization: mocks.getOrganization,
}))
vi.mock('~/app/services/github-octokit.server', () => ({
  resolveOctokitForRepository: () => ({}),
}))
vi.mock('~/app/services/github-sync/fetcher', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createFetcher: mocks.createFetcher,
}))
vi.mock('~/app/services/github-sync/store.server', () => ({
  createStore: mocks.createStore,
}))
vi.mock('~/app/services/github-sync/fetch-and-save-pr', () => ({
  fetchAndSavePr: mocks.fetchAndSavePr,
}))
vi.mock('~/app/services/github-sync/release-streams', () => ({
  listMissingTagRanges: mocks.listMissingTagRanges,
}))
vi.mock('~/app/services/cache.server', () => ({
  clearOrgCache: mocks.clearOrgCache,
}))
// The membership repair finds no active link and stops at its first query.
vi.mock('~/app/services/db.server', () => {
  const chain: Record<string, unknown> = {}
  for (const method of ['selectFrom', 'select', 'where']) {
    chain[method] = () => chain
  }
  chain.executeTakeFirst = async () => {
    mocks.events.push('repair: looked up active link')
    return undefined
  }
  return { db: chain }
})
vi.mock('~/app/services/github-app/link-events.server', () => ({
  tryLogGithubAppLinkEvent: vi.fn(),
}))

const { createCrawlJob } = await import('./crawl.server')
const { GraphQLResourceMissingError } =
  await import('~/app/services/github-sync/graphql-pagination')

const record = (event: unknown) => mocks.events.push(event)

function createStep() {
  return {
    run: async (name: string, fn: () => unknown) => {
      record(`step ${name}`)
      const output = await fn()
      record({ output: name, value: output })
      return output
    },
    progress: (current: number, total: number, message: string) =>
      record(`progress ${current}/${total} ${message}`),
    log: {
      info: (m: string) => record(`info ${m}`),
      warn: (m: string) => record(`warn ${m}`),
      error: (m: string) => record(`error ${m}`),
    },
  } as unknown as StepContext
}

type Repo = {
  id: string
  owner: string
  repo: string
  scanWatermark: string | null
  releaseStreams: { detectionMethod: 'branch' | 'tags' }[]
}

const tagRepo: Repo = {
  id: 'repo-tags',
  owner: 'acme',
  repo: 'app',
  scanWatermark: '2026-03-01T00:00:00Z',
  releaseStreams: [{ detectionMethod: 'tags' }],
}
const plainRepo: Repo = {
  id: 'repo-plain',
  owner: 'acme',
  repo: 'api',
  scanWatermark: null,
  releaseStreams: [],
}
const goneRepo: Repo = {
  id: 'repo-gone',
  owner: 'acme',
  repo: 'gone',
  scanWatermark: null,
  releaseStreams: [],
}

function organization(
  repositories: Repo[],
  method: 'token' | 'github_app' = 'token',
) {
  return {
    organizationSetting: { id: 'setting' },
    botLogins: [],
    repositories,
    integration: { method, privateToken: 'token' },
    githubAppLinks:
      method === 'github_app'
        ? [
            {
              installationId: 1,
              suspendedAt: null,
              membershipInitializedAt: null,
            },
            {
              installationId: 2,
              suspendedAt: null,
              membershipInitializedAt: 'x',
            },
          ]
        : [],
  }
}

function fakeFetcher(repo: string) {
  return {
    tags: async () => {
      record(`${repo}: fetcher.tags`)
      return [{ name: 'v1' }, { name: 'v2' }, { name: 'v3' }]
    },
    compareCommits: async (base: string, head: string) => {
      record(`${repo}: fetcher.compareCommits ${base}...${head}`)
      if (head === 'v3') throw Object.assign(new Error('gone'), { status: 404 })
      if (head === 'v4')
        throw Object.assign(new Error('timeout'), { status: 502 })
      return [`${base}..${head}`]
    },
    pullrequestList: async (stopBefore?: string) => {
      record(`${repo}: fetcher.pullrequestList ${stopBefore ?? '(all)'}`)
      if (repo === 'gone') {
        throw new GraphQLResourceMissingError('Repository acme/gone not found')
      }
      return {
        prs: [
          { number: 1, updatedAt: '2026-03-10T00:00:00Z' },
          { number: 2, updatedAt: '2026-03-09T00:00:00Z' },
          { number: 3, updatedAt: '2026-03-08T00:00:00Z' },
        ],
        complete: true,
      }
    },
  }
}

function fakeStore(repositoryId: string) {
  return {
    saveTags: async (tags: unknown[]) =>
      record(`${repositoryId}: store.saveTags ${tags.length}`),
    saveTagRange: async (range: unknown) =>
      record({ [`${repositoryId}: store.saveTagRange`]: range }),
    setScanWatermark: async (watermark: string) =>
      record(`${repositoryId}: store.setScanWatermark ${watermark}`),
    loader: {
      tags: async () => [],
      tagRanges: async () => new Map([['v0...v1', []]]),
    },
  }
}

async function crawl(
  org: ReturnType<typeof organization>,
  input: Record<string, unknown>,
) {
  mocks.getOrganization.mockResolvedValue(org)
  const triggerProcess = vi.fn(async (...args: unknown[]) => {
    record({ triggerProcess: args })
  })
  const job = createCrawlJob({ triggerProcess })
  const result = await job.run(createStep(), {
    organizationId: 'org-1',
    refresh: false,
    ...input,
  } as never)
  return { result, events: mocks.events }
}

describe('crawl job', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date('2026-03-16T00:00:00Z'),
      toFake: ['Date'],
    })
    mocks.events.length = 0
    mocks.createFetcher.mockImplementation(({ repo }: { repo: string }) =>
      fakeFetcher(repo),
    )
    mocks.createStore.mockImplementation(
      ({ repositoryId }: { repositoryId: string }) => fakeStore(repositoryId),
    )
    mocks.listMissingTagRanges.mockResolvedValue([
      { base: 'v1', head: 'v2' },
      { base: 'v2', head: 'v3' },
      { base: 'v3', head: 'v4' },
    ])
    mocks.fetchAndSavePr.mockImplementation(
      async (_fetcher: unknown, _store: unknown, number: number) => {
        record(`fetchAndSavePr #${number}`)
        if (number === 2) return false
        if (number === 3) throw new Error('rate limited')
        return true
      },
    )
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  test('sweeps every repository, skipping one that is gone', async () => {
    expect(
      await crawl(organization([tagRepo, goneRepo, plainRepo]), {}),
    ).toMatchSnapshot()
  })

  test('refresh lists everything and hands the whole org to process', async () => {
    expect(
      await crawl(organization([tagRepo]), { refresh: true }),
    ).toMatchSnapshot()
  })

  test('requested PR numbers skip the listing and the watermark', async () => {
    expect(
      await crawl(organization([tagRepo, plainRepo]), {
        repositoryId: 'repo-plain',
        prNumbers: [1, 2],
      }),
    ).toMatchSnapshot()
  })

  test('every listed PR saved: the watermark advances', async () => {
    mocks.fetchAndSavePr.mockResolvedValue(true)
    expect(await crawl(organization([plainRepo]), {})).toMatchSnapshot()
  })

  test('nothing updated: clears the cache and triggers an empty process', async () => {
    mocks.fetchAndSavePr.mockResolvedValue(false)
    expect(await crawl(organization([plainRepo]), {})).toMatchSnapshot()
  })

  test('GitHub App: repairs links whose membership was never initialized', async () => {
    expect(
      await crawl(organization([plainRepo], 'github_app'), {}),
    ).toMatchSnapshot()
  })

  test('an unknown repositoryId stops before any repository step', async () => {
    expect(
      await crawl(organization([plainRepo]), { repositoryId: 'nope' }),
    ).toMatchSnapshot()
  })
})
