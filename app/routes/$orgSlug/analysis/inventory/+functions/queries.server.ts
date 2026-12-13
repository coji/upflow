import {
  hiddenPrBreakdown,
  type HiddenPrBreakdownInput,
  type HiddenPrBreakdownRow,
} from '~/app/services/pr-query/conditions.server'
import {
  type PrScope,
  type ScopedPullRequestQuery,
  scopedPullRequests,
  teamPullRequests,
  withFilter,
} from '~/app/services/pr-query/scope.server'

import type { OpenPRInventoryRawRow } from './aggregate'

export interface InventoryQuery {
  sinceDate: string
  now: string
  /** false keeps bot-authored PRs, which the Inventory screen can show */
  excludeBots: boolean
}

/** PRs created by `now` that were still open at some point since `sinceDate`. */
const openDuring = (
  prs: ScopedPullRequestQuery,
  { sinceDate, now }: InventoryQuery,
) =>
  prs
    .where('pullRequests.pullRequestCreatedAt', '<=', now)
    .where(({ or, eb }) =>
      or([
        eb('pullRequests.mergedAt', 'is', null),
        eb('pullRequests.mergedAt', '>=', sinceDate),
      ]),
    )
    .where(({ or, eb }) =>
      or([
        eb('pullRequests.closedAt', 'is', null),
        eb('pullRequests.closedAt', '>=', sinceDate),
      ]),
    )

const inventoryPullRequests = (scope: PrScope, query: InventoryQuery) =>
  openDuring(
    query.excludeBots ? scopedPullRequests(scope) : teamPullRequests(scope),
    query,
  )

export const getOpenPRInventoryRawData = (
  scope: PrScope,
  query: InventoryQuery,
): Promise<OpenPRInventoryRawRow[]> =>
  withFilter(inventoryPullRequests(scope, query), scope)
    .select([
      'pullRequests.repositoryId',
      'pullRequests.number',
      'pullRequests.pullRequestCreatedAt',
      'pullRequests.mergedAt',
      'pullRequests.closedAt',
      'pullRequests.firstReviewedAt',
    ])
    .execute()

export const countOpenPRInventory = (
  scope: PrScope,
  query: InventoryQuery,
  breakdown: HiddenPrBreakdownInput,
): Promise<HiddenPrBreakdownRow> =>
  inventoryPullRequests(scope, query)
    .select(hiddenPrBreakdown(breakdown))
    .executeTakeFirstOrThrow()
