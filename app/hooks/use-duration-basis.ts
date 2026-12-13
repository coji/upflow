import { useRouteLoaderData } from 'react-router'
import {
  DEFAULT_DURATION_BASIS,
  type DurationBasis,
} from '~/app/libs/duration-basis'

/** Part of the $orgSlug layout loader's data that this hook reads. */
export interface DurationBasisLoaderData {
  durationBasis: DurationBasis
}

/** How the org counts PR elapsed time, from the $orgSlug layout loader. */
export function useDurationBasis(): DurationBasis {
  const data = useRouteLoaderData<DurationBasisLoaderData>(
    'routes/$orgSlug/_layout',
  )
  return data?.durationBasis ?? DEFAULT_DURATION_BASIS
}
