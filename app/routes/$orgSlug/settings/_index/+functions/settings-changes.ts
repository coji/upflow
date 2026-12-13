import type { OrganizationSettingsInput } from '../+schema'

/** 送られた値が、いま保存されている組織名・組織設定と 1 つでも違うか */
export function hasOrganizationSettingsChanges(
  current: Record<keyof OrganizationSettingsInput, unknown>,
  submitted: OrganizationSettingsInput,
): boolean {
  return (Object.keys(submitted) as (keyof OrganizationSettingsInput)[]).some(
    (key) => submitted[key] !== current[key],
  )
}
