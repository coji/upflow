import type { createFetcher } from './fetcher'
import type { createStore } from './store.server'

export type PrFetcher = Pick<
  ReturnType<typeof createFetcher>,
  'pullrequest' | 'commits' | 'comments' | 'reviews' | 'timelineItems' | 'files'
>
export type PrStore = Pick<
  ReturnType<typeof createStore>,
  'getFetchedAt' | 'savePrData'
>

export const fetchAndSavePr = async (
  fetcher: PrFetcher,
  store: PrStore,
  prNumber: number,
): Promise<boolean> => {
  const expectedFetchedAt = await store.getFetchedAt(prNumber)
  const [prMetadata, commits, discussions, reviews, timelineItems, files] =
    await Promise.all([
      fetcher.pullrequest(prNumber),
      fetcher.commits(prNumber),
      fetcher.comments(prNumber),
      fetcher.reviews(prNumber),
      fetcher.timelineItems(prNumber),
      fetcher.files(prNumber),
    ])
  return store.savePrData(
    { ...prMetadata, files },
    { commits, reviews, discussions, timelineItems },
    expectedFetchedAt,
  )
}
