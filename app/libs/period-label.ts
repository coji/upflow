import { m } from '~/app/paraglide/messages'

/** Label of an analysis period: "3 months" / "3 か月", "1 year", "All time". */
export function periodLabel(months: number | 'all'): string {
  if (months === 'all') return m.period_all_time()
  if (months === 12) return m.period_one_year()
  return m.period_months({ count: months })
}
