import { useRouteLoaderData } from 'react-router'
import { DEFAULT_TIMEZONE } from '~/app/libs/constants'

/** Part of the $orgSlug layout loader's data that this hook reads. */
export interface TimezoneLoaderData {
  timezone: string
}

/** The org's time zone, from the $orgSlug layout loader; the default outside it. */
export function useTimezone(): string {
  const data = useRouteLoaderData<TimezoneLoaderData>('routes/$orgSlug/_layout')
  return data?.timezone ?? DEFAULT_TIMEZONE
}
