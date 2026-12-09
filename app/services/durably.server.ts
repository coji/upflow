import { createDurably, createDurablyHandler } from '@coji/durably'
import SQLite from 'better-sqlite3'
import path from 'node:path'
import { SqliteDialect } from 'kysely'
import { createDurablyAuth } from '~/app/services/durably-auth.server'
import { resolveDataDir } from '~/db/data-dir'
import { registerDurablySentryListeners } from '~/app/libs/sentry-node.server'
import { backfillJob } from '~/app/services/jobs/backfill.server'
import { classifyJob } from '~/app/services/jobs/classify.server'
import { createCrawlJob } from '~/app/services/jobs/crawl.server'
import { createProcessJob } from '~/app/services/jobs/process.server'

function createDurablyInstance() {
  const database = new SQLite(path.join(resolveDataDir(), 'durably.db'))
  database.pragma('journal_mode = WAL')

  const dialect = new SqliteDialect({ database })

  const instance = createDurably({
    dialect,
    retainRuns: '7d',
    leaseMs: 300_000,
    leaseRenewIntervalMs: 30_000,
    jobs: {
      backfill: backfillJob,
      classify: classifyJob,
      crawl: createCrawlJob({
        triggerProcess: (input, options): Promise<unknown> =>
          instance.jobs.process.trigger(input, options),
      }),
      process: createProcessJob({
        triggerClassify: (input, options): Promise<unknown> =>
          instance.jobs.classify.trigger(input, options),
      }),
    },
  })
  return instance
}

// HMR-safe singleton
declare global {
  var __durably: ReturnType<typeof createDurablyInstance> | undefined
}

if (!globalThis.__durably) {
  globalThis.__durably = createDurablyInstance()
  registerDurablySentryListeners(globalThis.__durably)
}
export const durably = globalThis.__durably

export const durablyHandler = createDurablyHandler(durably, {
  auth: createDurablyAuth(),
})

await durably.init()
