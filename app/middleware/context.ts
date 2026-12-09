import { createContext } from 'react-router'
import type { OrgContext } from '~/app/services/auth.server'

export const orgContext = createContext<OrgContext>()
export const timezoneContext = createContext<string>()
export const teamContext = createContext<string | null>()
