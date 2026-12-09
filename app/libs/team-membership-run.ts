/** The period fields of a teamMemberships row. A null start means "always". */
export interface MembershipPeriod {
  id: string
  teamId: string
  login: string
  effectiveFrom: string | null
  effectiveTo: string | null
}

const isEmpty = (row: MembershipPeriod) =>
  row.effectiveFrom !== null &&
  row.effectiveTo !== null &&
  row.effectiveTo <= row.effectiveFrom

/**
 * The unbroken run of rows that ends with `current`: each earlier row ends
 * exactly where the next one starts, for the same person in the same team.
 * A role change splits one membership into such a run, so the run is the
 * membership as the person sees it. Latest first, `current` included. Rows
 * with an empty period never applied and are skipped.
 */
export function membershipRun<T extends MembershipPeriod>(
  rows: readonly T[],
  current: T,
): T[] {
  const login = current.login.toLowerCase()
  const candidates = rows.filter(
    (r) =>
      r.teamId === current.teamId &&
      r.login.toLowerCase() === login &&
      r.id !== current.id &&
      !isEmpty(r),
  )
  const run = [current]
  let head = current
  while (head.effectiveFrom !== null) {
    const start = head.effectiveFrom
    const prev = candidates.find((r) => r.effectiveTo === start)
    if (!prev || run.includes(prev)) break
    run.push(prev)
    head = prev
  }
  return run
}

/** When the person joined the team, counting from the start of the run. */
export const membershipSince = <T extends MembershipPeriod>(
  rows: readonly T[],
  current: T,
): string | null => membershipRun(rows, current).at(-1)?.effectiveFrom ?? null
