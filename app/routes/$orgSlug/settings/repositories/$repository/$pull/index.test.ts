import { RouterContextProvider } from 'react-router'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { orgContext } from '~/app/middleware/context'
import { toOrgId } from '~/app/types/organization'

const queries = vi.hoisted(() => ({
  getRepository: vi.fn(),
  getPullRequest: vi.fn(),
  getPullRequestRawData: vi.fn(),
  getPullRequestReviewers: vi.fn(),
  getPullRequestReviews: vi.fn(),
}))
const createFetcher = vi.hoisted(() => vi.fn())

vi.mock('./queries.server', () => queries)
vi.mock('~/app/services/github-app/integration-queries.server', () => ({
  getIntegration: vi.fn().mockResolvedValue(null),
  getGithubAppLinks: vi.fn().mockResolvedValue([]),
}))
vi.mock('~/app/services/github-octokit.server', () => ({
  resolveOctokitForRepository: vi.fn().mockReturnValue({}),
}))
vi.mock('~/app/services/github-sync/fetcher', () => ({ createFetcher }))
vi.mock('~/app/services/github-sync/store.server', () => ({
  createStore: vi.fn(),
}))

const { action, loader } = await import('./index')

const params = { orgSlug: 'org', repository: 'repo-1', pull: '42' }

/** An org admin; `superAdmin` also makes the user a system operator (user.role 'admin') */
const contextFor = ({ superAdmin }: { superAdmin: boolean }) => {
  const context = new RouterContextProvider()
  context.set(orgContext, {
    user: { role: superAdmin ? 'admin' : 'user' } as never,
    organization: { id: toOrgId('org-1'), name: 'Org', slug: 'org' },
    sessionId: 's-1',
    membership: { id: 'm-1', role: 'admin' },
  })
  return context
}

const callAction = (intent: string, { superAdmin = true } = {}) => {
  const body = new FormData()
  body.set('intent', intent)
  return action({
    request: new Request('http://localhost/x', { method: 'POST', body }),
    params,
    context: contextFor({ superAdmin }),
  } as never)
}

const callLoader = ({ superAdmin }: { superAdmin: boolean }) =>
  loader({
    request: new Request('http://localhost/x'),
    params,
    context: contextFor({ superAdmin }),
  } as never)

describe('PR detail loader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queries.getPullRequest.mockResolvedValue({ number: 42, title: 'Fix' })
    queries.getPullRequestReviews.mockResolvedValue([])
    queries.getPullRequestReviewers.mockResolvedValue([])
    queries.getPullRequestRawData.mockResolvedValue({
      commits: [{ sha: 'abc' }],
      reviews: [],
      discussions: [],
      timelineItems: null,
    })
  })

  test('an org admin gets the readable data but not the raw GitHub payload', async () => {
    const result = await callLoader({ superAdmin: false })

    expect(result.storeData).toBeNull()
    expect(result.pull).toMatchObject({ number: 42 })
    expect(queries.getPullRequestRawData).not.toHaveBeenCalled()
  })

  test('a super admin also gets the raw GitHub payload', async () => {
    const result = await callLoader({ superAdmin: true })

    expect(result.storeData).toEqual({
      commits: [{ sha: 'abc' }],
      reviews: [],
      discussions: [],
      timelineItems: [],
    })
  })
})

describe('PR detail action', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queries.getRepository.mockResolvedValue({
      id: 'repo-1',
      owner: 'acme',
      repo: 'widget',
    })
  })

  test.each(['compare', 'refresh'])(
    '%s returns 404 for a PR the org has not crawled',
    async (intent) => {
      queries.getPullRequest.mockResolvedValue(undefined)

      const thrown = await callAction(intent).catch((e: unknown) => e)
      expect(thrown).toBeInstanceOf(Response)
      expect((thrown as Response).status).toBe(404)
      expect(createFetcher).not.toHaveBeenCalled()
    },
  )

  test('compare is refused for an org admin who is not a super admin', async () => {
    queries.getPullRequest.mockResolvedValue({ number: 42 })

    const thrown = await callAction('compare', { superAdmin: false }).catch(
      (e: unknown) => e,
    )
    expect(thrown).toBeInstanceOf(Response)
    expect((thrown as Response).status).toBe(403)
    expect(createFetcher).not.toHaveBeenCalled()
  })

  test('compare fetches from GitHub for a known PR', async () => {
    queries.getPullRequest.mockResolvedValue({ number: 42 })
    const fetcher = {
      commits: vi.fn().mockResolvedValue([]),
      comments: vi.fn().mockResolvedValue([]),
      reviews: vi.fn().mockResolvedValue([]),
      timelineItems: vi.fn().mockResolvedValue([]),
    }
    createFetcher.mockReturnValue(fetcher)

    const result = await callAction('compare')
    expect(result).toMatchObject({ intent: 'compare' })
    expect(fetcher.commits).toHaveBeenCalledWith(42)
  })
})
