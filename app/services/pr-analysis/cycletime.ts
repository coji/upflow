import { filter, first, last, pipe, sortBy } from 'remeda'
import dayjs from '~/app/libs/dayjs'

interface codingTimeProps {
  firstCommittedAt: string | null
  pickupStartedAt: string | null
  pullRequestCreatedAt: string | null
}
export const codingTime = ({
  firstCommittedAt,
  pickupStartedAt,
  pullRequestCreatedAt,
}: codingTimeProps) => {
  const end = pickupStartedAt ?? pullRequestCreatedAt
  if (firstCommittedAt && end) {
    return Math.abs(
      dayjs.utc(end).diff(dayjs.utc(firstCommittedAt), 'days', true),
    )
  }
  return null
}

interface pickupTimeProps {
  pickupTimeDays: number | null
  pullRequestCreatedAt: string
  firstReviewedAt: string | null
  mergedAt: string | null
}
export const pickupTime = ({
  pickupTimeDays,
  pullRequestCreatedAt,
  firstReviewedAt,
  mergedAt,
}: pickupTimeProps) => {
  if (pickupTimeDays != null) return pickupTimeDays

  if (firstReviewedAt) {
    return Math.abs(
      dayjs
        .utc(firstReviewedAt)
        .diff(dayjs.utc(pullRequestCreatedAt), 'days', true),
    )
  }
  if (mergedAt) {
    return Math.abs(
      dayjs.utc(mergedAt).diff(dayjs.utc(pullRequestCreatedAt), 'days', true),
    )
  }
  return null
}

interface reviewTimeProps {
  firstReviewedAt: string | null
  mergedAt: string | null
}
export const reviewTime = ({ firstReviewedAt, mergedAt }: reviewTimeProps) => {
  if (firstReviewedAt && mergedAt) {
    return Math.abs(
      dayjs.utc(mergedAt).diff(dayjs.utc(firstReviewedAt), 'days', true),
    )
  }
  return null
}

interface deployTimeProps {
  mergedAt: string | null
  releasedAt: string | null
}
export const deployTime = ({ mergedAt, releasedAt }: deployTimeProps) => {
  if (mergedAt && releasedAt) {
    return Math.abs(
      dayjs.utc(releasedAt).diff(dayjs.utc(mergedAt), 'days', true),
    )
  }
  return null
}

interface totalTimeProps {
  firstCommittedAt: string | null
  pullRequestCreatedAt: string
  firstReviewedAt: string | null
  mergedAt: string | null
  releasedAt: string | null
}
export const totalTime = ({
  firstCommittedAt,
  pullRequestCreatedAt,
  firstReviewedAt,
  mergedAt,
  releasedAt,
}: totalTimeProps) => {
  const times = pipe(
    [
      firstCommittedAt,
      pullRequestCreatedAt,
      firstReviewedAt,
      mergedAt,
      releasedAt,
    ],
    filter((x) => !!x),
    sortBy((x) => dayjs.utc(x).unix()),
  )
  const firstTime = first(times)
  const lastTime = last(times)
  if (firstTime && lastTime) {
    return dayjs.utc(lastTime).diff(dayjs.utc(firstTime), 'days', true)
  }
  return null
}

/**
 * リリースの流れで数えるときのリリース時刻・Deploy Time・Total Time。
 * PR に保存した値は流れのうち最も早いリリースで数えているので、流れを選んだら数え直す。
 */
export const releaseTimesForStream = (props: totalTimeProps) => ({
  releasedAt: props.releasedAt,
  deployTime: deployTime(props),
  totalTime: totalTime(props),
})
