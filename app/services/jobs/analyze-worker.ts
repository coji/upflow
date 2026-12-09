/**
 * Worker thread for CPU-intensive PR analysis.
 *
 * IMPORTANT: module.register() must be called before any ~/... imports.
 */
if (import.meta.url.endsWith('.ts')) {
  const { register } = await import('node:module')
  register('./path-alias-hooks.mjs', import.meta.url)
}

import 'dotenv/config'
import { parentPort, workerData } from 'node:worker_threads'
import type { ReleaseStreamConfig } from '~/app/services/github-sync/release-streams'
import type { OrganizationId } from '~/app/types/organization'

interface WorkerInput {
  organizationId: string
  repositoryId: string
  releaseStreams: ReleaseStreamConfig[]
  botLogins: string[]
  filterPrNumbers?: number[]
}

const input = workerData as WorkerInput
const orgId = input.organizationId as OrganizationId

const [
  { buildPullRequests },
  { createStore },
  { listPendingReleasePrNumbers },
  { getTenantDb },
] = (await Promise.all([
  import('~/app/services/github-sync/pullrequest'),
  import('~/app/services/github-sync/store.server'),
  import('~/app/services/release-streams.server'),
  import('~/app/services/tenant-db.server'),
])) as [
  {
    buildPullRequests: typeof import('~/app/services/github-sync/pullrequest').buildPullRequests
  },
  {
    createStore: typeof import('~/app/services/github-sync/store.server').createStore
  },
  {
    listPendingReleasePrNumbers: typeof import('~/app/services/release-streams.server').listPendingReleasePrNumbers
  },
  {
    getTenantDb: typeof import('~/app/services/tenant-db.server').getTenantDb
  },
]

const store = createStore({
  organizationId: orgId,
  repositoryId: input.repositoryId,
})
store.preloadAll()

const result: Awaited<ReturnType<typeof buildPullRequests>> =
  await buildPullRequests(
    {
      organizationId: orgId,
      repositoryId: input.repositoryId,
      releaseStreams: input.releaseStreams,
      botLogins: new Set(input.botLogins),
    },
    await store.loader.pullrequests(),
    store.loader,
    input.filterPrNumbers ? new Set(input.filterPrNumbers) : undefined,
    input.filterPrNumbers
      ? await listPendingReleasePrNumbers(
          getTenantDb(orgId),
          input.repositoryId,
        )
      : undefined,
  )

parentPort?.postMessage({
  ...result,
  botUsers: [...result.botUsers],
})
