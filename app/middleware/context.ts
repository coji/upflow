import { createContext } from 'react-router'
import type { DurationBasis } from '~/app/libs/duration-basis'
import type { OrgContext } from '~/app/services/auth.server'

export const orgContext = createContext<OrgContext>()
export const timezoneContext = createContext<string>()
export const durationBasisContext = createContext<DurationBasis>()
export const teamContext = createContext<string | null>()
