import { Link, href, useParams } from 'react-router'
import { m } from '~/app/paraglide/messages'

/**
 * Says how durations on the page are counted. The basis is the org's setting
 * (Settings > General), shared with Review Stacks and every other screen, so
 * admins get a link there rather than a per-page switch.
 */
export function DurationBasisNote({
  businessDaysOnly,
  isAdmin,
}: {
  businessDaysOnly: boolean
  isAdmin: boolean
}) {
  const { orgSlug = '' } = useParams()
  return (
    <p className="text-muted-foreground text-sm">
      {businessDaysOnly
        ? m.throughput_basis_business()
        : m.throughput_basis_calendar()}
      {isAdmin && (
        <>
          {' '}
          <Link
            to={href('/:orgSlug/settings', { orgSlug })}
            className="text-foreground underline underline-offset-4"
          >
            {m.throughput_basis_change_in_settings()}
          </Link>
        </>
      )}
    </p>
  )
}
