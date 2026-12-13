import { useSearchParams } from 'react-router'
import { m } from '~/app/paraglide/messages'

/**
 * Says how durations on this page are counted, and switches between
 * business days and calendar days. Review Stacks counts calendar days, so
 * the basis must be visible wherever the two could be compared.
 */
export function DurationBasisNote({
  businessDaysOnly,
}: {
  businessDaysOnly: boolean
}) {
  const [, setSearchParams] = useSearchParams()
  return (
    <p className="text-muted-foreground text-sm">
      {businessDaysOnly
        ? m.throughput_basis_business()
        : m.throughput_basis_calendar()}{' '}
      <button
        type="button"
        className="text-foreground underline underline-offset-4"
        onClick={() =>
          setSearchParams(
            (prev) => {
              if (businessDaysOnly) prev.set('businessDays', '0')
              else prev.delete('businessDays')
              return prev
            },
            { preventScrollReset: true },
          )
        }
      >
        {businessDaysOnly
          ? m.throughput_basis_to_calendar()
          : m.throughput_basis_to_business()}
      </button>
    </p>
  )
}
