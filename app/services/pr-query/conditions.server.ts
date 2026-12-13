import type { Expression, ExpressionBuilder, SqlBool } from 'kysely'
import type { HiddenPrReason } from '~/app/libs/hidden-prs'
import { PR_TYPES, type PrType } from '~/app/libs/pr-type'
import { SUBMITTED_REVIEW_STATES } from '~/app/libs/review-status'
import type { PrFilterPattern } from '~/app/libs/pr-title-filter'
import type * as TenantDB from '~/app/services/tenant-type'

export const DEFAULT_ALLOWED_PR_TYPES: readonly PrType[] = ['normal']

export function excludeBots(
  eb: ExpressionBuilder<
    TenantDB.DB & { companyGithubUsers: TenantDB.CompanyGithubUsers },
    keyof TenantDB.DB | 'companyGithubUsers'
  >,
) {
  return eb.or([
    eb('companyGithubUsers.type', 'is', null),
    eb('companyGithubUsers.type', '!=', 'Bot'),
  ])
}

/**
 * A review request the reviewer still owes: requested, and no review from
 * that reviewer since. GitHub drops a request once the reviewer submits a
 * review, so a request older than the reviewer's latest review is stale and a
 * newer one is a re-request. Every screen that lists who is waiting to review
 * reads requests through this, so they agree on who owes a review.
 */
export function reviewRequestPending(
  eb: ExpressionBuilder<TenantDB.DB, 'pullRequestReviewers'>,
) {
  return eb.and([
    eb('pullRequestReviewers.requestedAt', 'is not', null),
    eb.not(
      eb.exists(
        eb
          .selectFrom('pullRequestReviews as answeringReview')
          .select(eb.lit(1).as('answered'))
          .whereRef(
            'answeringReview.pullRequestNumber',
            '=',
            'pullRequestReviewers.pullRequestNumber',
          )
          .whereRef(
            'answeringReview.repositoryId',
            '=',
            'pullRequestReviewers.repositoryId',
          )
          .where((reb) =>
            reb(
              reb.fn('lower', ['answeringReview.reviewer']),
              '=',
              reb.fn('lower', ['pullRequestReviewers.reviewer']),
            ),
          )
          .where('answeringReview.state', 'in', [...SUBMITTED_REVIEW_STATES])
          .whereRef(
            'answeringReview.submittedAt',
            '>=',
            'pullRequestReviewers.requestedAt',
          ),
      ),
    ),
  ])
}

export function excludePrTitleFilters(patterns: readonly PrFilterPattern[]) {
  return (eb: ExpressionBuilder<TenantDB.DB, 'pullRequests'>) => {
    if (patterns.length === 0) {
      return eb.lit(true)
    }
    return eb.and(
      patterns.map(({ target, pattern }) =>
        eb(
          eb.fn('instr', [
            eb.fn('lower', [
              target === 'branch'
                ? 'pullRequests.sourceBranch'
                : 'pullRequests.title',
            ]),
            eb.val(pattern),
          ]),
          '=',
          0,
        ),
      ),
    )
  }
}

export function filterPrTypes(allowed: readonly PrType[]) {
  return (eb: ExpressionBuilder<TenantDB.DB, 'pullRequests'>) => {
    if (PR_TYPES.every((t) => allowed.includes(t))) {
      return eb.lit(true)
    }
    return eb.or([
      eb('pullRequests.prType', 'is', null),
      eb('pullRequests.prType', 'in', [...allowed]),
    ])
  }
}

export interface HiddenPrBreakdownInput {
  prTypes: readonly PrType[]
  typesApplicable: boolean
  enabledPatterns: readonly PrFilterPattern[]
  filterActive: boolean
  hideDrafts?: boolean
}

/**
 * 非表示理由ごとの件数を 1 回の scan で数える select 式 (`HIDDEN_PR_REASONS` の順)。
 * 各列は「その理由に該当し、手前の有効な理由には該当しない」PR の数。
 * 呼び出し側の query は種別・Draft・パターンで絞り込まず、画面の母集団だけを WHERE に置くこと。
 */
export function hiddenPrBreakdown(input: HiddenPrBreakdownInput) {
  return (eb: ExpressionBuilder<TenantDB.DB, 'pullRequests'>) => {
    const reasons: {
      reason: HiddenPrReason
      matches: Expression<SqlBool>
      active: boolean
    }[] = [
      ...(['release', 'template-merge', 'dependency'] as const).map((t) => ({
        reason: t,
        matches: input.typesApplicable
          ? eb('pullRequests.prType', 'is', t)
          : eb.lit(false),
        active: input.typesApplicable && !input.prTypes.includes(t),
      })),
      {
        reason: 'draft',
        matches:
          input.hideDrafts === undefined
            ? eb.lit(false)
            : eb('pullRequests.isDraft', '=', 1),
        active: input.hideDrafts === true,
      },
      {
        reason: 'filter',
        matches:
          input.enabledPatterns.length === 0
            ? eb.lit(false)
            : eb.not(excludePrTitleFilters(input.enabledPatterns)(eb)),
        active: input.filterActive,
      },
    ]

    const column = (index: number) => {
      const earlierActive = reasons
        .slice(0, index)
        .filter((r) => r.active)
        .map((r) => r.matches)
      const condition =
        earlierActive.length === 0
          ? reasons[index].matches
          : eb.and([reasons[index].matches, eb.not(eb.or(earlierActive))])
      return eb.fn.coalesce(
        eb.fn.sum<number>(
          eb.case().when(condition).then(eb.lit(1)).else(eb.lit(0)).end(),
        ),
        eb.lit(0),
      )
    }

    return [
      column(0).as('hiddenRelease'),
      column(1).as('hiddenTemplateMerge'),
      column(2).as('hiddenDependency'),
      column(3).as('hiddenDraft'),
      column(4).as('hiddenFilter'),
    ]
  }
}

export interface HiddenPrBreakdownRow {
  hiddenRelease: number | string
  hiddenTemplateMerge: number | string
  hiddenDependency: number | string
  hiddenDraft: number | string
  hiddenFilter: number | string
}
