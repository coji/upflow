import { zx } from '@coji/zodix/v4'
import { createPatch } from 'diff'
import { useEffect, useMemo, useRef } from 'react'
import { href, useFetcher, useRevalidator } from 'react-router'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { Badge, Button, HStack, Heading, Stack } from '~/app/components/ui'
import {
  getErrorMessage,
  getErrorMessageForLog,
} from '~/app/libs/error-message'
import { orgContext } from '~/app/middleware/context'
import {
  getGithubAppLinks,
  getIntegration,
} from '~/app/services/github-app/integration-queries.server'
import { resolveOctokitForRepository } from '~/app/services/github-octokit.server'
import { processConcurrencyKey } from '~/app/services/jobs/concurrency-keys.server'
import { createFetcher } from '~/app/services/github-sync/fetcher'
import { fetchAndSavePr } from '~/app/services/github-sync/fetch-and-save-pr'
import { createStore } from '~/app/services/github-sync/store.server'
import type { Route } from './+types/index'
import {
  getPullRequest,
  getPullRequestRawData,
  getPullRequestReviewers,
  getPullRequestReviews,
  getRepository,
} from './queries.server'
import { m } from '~/app/paraglide/messages'

export const handle = {
  breadcrumb: (
    data: Awaited<ReturnType<typeof loader>>,
    params: { orgSlug: string; repository: string; pull: string },
  ) => ({
    label: `#${data.pull?.number}`,
    to: href('/:orgSlug/settings/repositories/:repository/:pull', {
      orgSlug: params.orgSlug,
      repository: params.repository,
      pull: params.pull,
    }),
  }),
}

export const loader = async ({ params, context }: Route.LoaderArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId, pull: pullId } = zx.parseParams(params, {
    repository: z.string(),
    pull: zx.NumAsString,
  })

  const pull = await getPullRequest(organization.id, repositoryId, pullId)
  if (!pull) {
    throw new Response(m.not_found_pull_request(), { status: 404 })
  }

  const [rawData, processedReviews, processedReviewers] = await Promise.all([
    getPullRequestRawData(organization.id, repositoryId, pullId),
    getPullRequestReviews(organization.id, repositoryId, pullId),
    getPullRequestReviewers(organization.id, repositoryId, pullId),
  ])

  return {
    pull,
    storeData: rawData
      ? {
          commits: rawData.commits as unknown[],
          reviews: rawData.reviews as unknown[],
          discussions: rawData.discussions as unknown[],
          timelineItems: (rawData.timelineItems ?? []) as unknown[],
        }
      : { commits: [], reviews: [], discussions: [], timelineItems: [] },
    processedReviews,
    processedReviewers,
  }
}

const intentSchema = z.enum(['compare', 'refresh'])

export const action = async ({
  request,
  params,
  context,
}: Route.ActionArgs) => {
  const { organization } = context.get(orgContext)
  const { repository: repositoryId, pull: pullId } = zx.parseParams(params, {
    repository: z.string(),
    pull: zx.NumAsString,
  })

  const formData = await request.formData()
  const intent = intentSchema.parse(formData.get('intent'))

  const [repository, pull, integration, githubAppLinks] = await Promise.all([
    getRepository(organization.id, repositoryId),
    getPullRequest(organization.id, repositoryId, pullId),
    getIntegration(organization.id),
    getGithubAppLinks(organization.id),
  ])
  if (!repository) {
    throw new Response(m.not_found_repository(), { status: 404 })
  }
  if (!pull) {
    throw new Response(m.not_found_pull_request(), { status: 404 })
  }
  if (repository.owner === null || repository.repo === null) {
    throw new Response(m.repo_not_configured(), { status: 422 })
  }

  let octokit: ReturnType<typeof resolveOctokitForRepository>
  try {
    octokit = resolveOctokitForRepository({
      integration,
      githubAppLinks,
      repository,
    })
  } catch (e) {
    throw new Response(getErrorMessageForLog(e), { status: 422 })
  }

  const fetcher = createFetcher({
    owner: repository.owner,
    repo: repository.repo,
    octokit,
  })

  return match(intent)
    .with('compare', async () => {
      const [commits, comments, reviews, timelineItems] = await Promise.all([
        fetcher.commits(pullId),
        fetcher.comments(pullId),
        fetcher.reviews(pullId),
        fetcher.timelineItems(pullId),
      ])
      return {
        intent: 'compare' as const,
        commits,
        comments,
        reviews,
        timelineItems,
      }
    })
    .with('refresh', async () => {
      const store = createStore({
        organizationId: organization.id,
        repositoryId,
      })
      if (!(await fetchAndSavePr(fetcher, store, pullId))) {
        return {
          intent: 'refresh' as const,
          success: false as const,
          message: m.pull_not_saved(),
        }
      }

      const { durably } = await import('~/app/services/durably.server')
      try {
        await durably.jobs.process.triggerAndWait(
          {
            organizationId: organization.id,
            scopes: [{ repositoryId, prNumbers: [Number(pullId)] }],
          },
          {
            concurrencyKey: processConcurrencyKey(organization.id),
            labels: { organizationId: organization.id },
          },
        )
      } catch (e) {
        throw new Response(
          m.pull_process_failed({ reason: getErrorMessage(e) }),
          {
            status: 500,
          },
        )
      }

      return { intent: 'refresh' as const, success: true as const }
    })
    .exhaustive()
}

const UnifiedDiff = ({
  dbData,
  githubData,
  label,
}: {
  dbData: unknown[]
  githubData: unknown[]
  label: string
}) => {
  const patch = useMemo(
    () =>
      createPatch(
        label,
        JSON.stringify(dbData, null, 2),
        JSON.stringify(githubData, null, 2),
        'DB',
        'GitHub',
      ),
    [dbData, githubData, label],
  )

  return (
    <pre className="max-h-96 overflow-auto rounded border p-2 text-xs leading-relaxed">
      {patch.split('\n').map((line, i) => {
        let className = ''
        if (line.startsWith('+') && !line.startsWith('+++')) {
          className =
            'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          className =
            'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
        } else if (line.startsWith('@@')) {
          className = 'text-blue-600 dark:text-blue-400'
        }
        return (
          <div key={i} className={className}>
            {line}
          </div>
        )
      })}
    </pre>
  )
}

interface ComparisonSectionProps {
  title: string
  storeItems: unknown[]
  githubItems?: unknown[]
}

const ComparisonSection = ({
  title,
  storeItems,
  githubItems,
}: ComparisonSectionProps) => {
  const hasDiff =
    githubItems !== undefined &&
    JSON.stringify(storeItems) !== JSON.stringify(githubItems)

  return (
    <div className="space-y-2">
      <HStack>
        <Heading as="h3" size="sm">
          {title}
        </Heading>
        <Badge variant="secondary">DB: {storeItems.length}</Badge>
        {githubItems !== undefined && (
          <>
            <Badge variant="secondary">GitHub: {githubItems.length}</Badge>
            {hasDiff ? (
              <Badge variant="destructive">{m.pull_differs()}</Badge>
            ) : (
              <Badge variant="outline">{m.pull_matches()}</Badge>
            )}
          </>
        )}
      </HStack>

      {githubItems !== undefined && hasDiff && (
        <UnifiedDiff
          dbData={storeItems}
          githubData={githubItems}
          label={title}
        />
      )}

      <details>
        <summary className="text-muted-foreground cursor-pointer text-sm">
          {m.pull_db_json()}
        </summary>
        <pre className="bg-muted max-h-64 overflow-auto rounded p-2 text-xs">
          {JSON.stringify(storeItems, null, 2)}
        </pre>
      </details>

      {githubItems !== undefined && (
        <details>
          <summary className="text-muted-foreground cursor-pointer text-sm">
            {m.pull_github_json()}
          </summary>
          <pre className="bg-muted max-h-64 overflow-auto rounded p-2 text-xs">
            {JSON.stringify(githubItems, null, 2)}
          </pre>
        </details>
      )}
    </div>
  )
}

const RepositoryPullsIndexPage = ({
  loaderData: { pull, storeData, processedReviews, processedReviewers },
}: Route.ComponentProps) => {
  const compareFetcher = useFetcher<typeof action>()
  const refreshFetcher = useFetcher<typeof action>()
  const revalidator = useRevalidator()

  const isComparing =
    compareFetcher.state !== 'idle' &&
    compareFetcher.formData?.get('intent') === 'compare'
  const isRefreshing =
    refreshFetcher.state !== 'idle' &&
    refreshFetcher.formData?.get('intent') === 'refresh'

  const compareData =
    compareFetcher.data?.intent === 'compare' ? compareFetcher.data : undefined

  const refreshData =
    refreshFetcher.data?.intent === 'refresh' ? refreshFetcher.data : undefined

  const lastRefreshRef = useRef<typeof refreshData>(undefined)
  useEffect(() => {
    if (refreshData?.success && refreshData !== lastRefreshRef.current) {
      lastRefreshRef.current = refreshData
      revalidator.revalidate()
    }
  }, [refreshData, revalidator])

  return (
    <Stack gap="6">
      <div className="space-y-1">
        <Heading size="lg">{m.pull_details()}</Heading>
        <details>
          <summary className="text-muted-foreground cursor-pointer text-sm">
            {m.pull_raw_json()}
          </summary>
          <pre className="bg-muted max-h-64 overflow-auto rounded p-2 text-xs">
            {JSON.stringify(pull, null, 2)}
          </pre>
        </details>
      </div>

      <HStack>
        <compareFetcher.Form method="post">
          <input type="hidden" name="intent" value="compare" />
          <Button type="submit" disabled={isComparing || isRefreshing}>
            {isComparing ? m.pull_fetching() : m.pull_compare()}
          </Button>
        </compareFetcher.Form>

        <refreshFetcher.Form method="post">
          <input type="hidden" name="intent" value="refresh" />
          <Button
            type="submit"
            variant="secondary"
            disabled={isComparing || isRefreshing}
          >
            {isRefreshing ? m.pull_refreshing() : m.pull_refresh()}
          </Button>
        </refreshFetcher.Form>

        {refreshData?.success === true && (
          <Badge variant="default">{m.pull_refreshed()}</Badge>
        )}
        {refreshData?.success === false && (
          <p className="text-destructive text-sm">{refreshData.message}</p>
        )}
      </HStack>

      <Stack gap="4">
        <Heading size="lg">{m.pull_raw_data()}</Heading>
        <ComparisonSection
          title={m.pull_section_commits()}
          storeItems={storeData.commits}
          githubItems={compareData?.commits}
        />
        <ComparisonSection
          title={m.pull_section_reviews()}
          storeItems={storeData.reviews}
          githubItems={compareData?.reviews}
        />
        <ComparisonSection
          title={m.pull_section_discussions()}
          storeItems={storeData.discussions}
          githubItems={compareData?.comments}
        />
        <ComparisonSection
          title={m.pull_section_timeline_items()}
          storeItems={storeData.timelineItems}
          githubItems={compareData?.timelineItems}
        />
      </Stack>

      <Stack gap="4">
        <Heading size="lg">{m.pull_processed()}</Heading>
        <div className="space-y-2">
          <HStack>
            <Heading as="h3" size="sm">
              {m.pull_section_pr_reviews()}
            </Heading>
            <Badge variant="secondary">{processedReviews.length}</Badge>
          </HStack>
          <details>
            <summary className="text-muted-foreground cursor-pointer text-sm">
              pullRequestReviews (JSON)
            </summary>
            <pre className="bg-muted max-h-64 overflow-auto rounded p-2 text-xs">
              {JSON.stringify(processedReviews, null, 2)}
            </pre>
          </details>
        </div>

        <div className="space-y-2">
          <HStack>
            <Heading as="h3" size="sm">
              {m.pull_section_pr_reviewers()}
            </Heading>
            <Badge variant="secondary">{processedReviewers.length}</Badge>
          </HStack>
          <details>
            <summary className="text-muted-foreground cursor-pointer text-sm">
              pullRequestReviewers (JSON)
            </summary>
            <pre className="bg-muted max-h-64 overflow-auto rounded p-2 text-xs">
              {JSON.stringify(processedReviewers, null, 2)}
            </pre>
          </details>
        </div>
      </Stack>
    </Stack>
  )
}
export default RepositoryPullsIndexPage
