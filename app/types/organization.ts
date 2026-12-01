export type OrganizationId = string & { readonly __brand: 'OrganizationId' }

export const toOrgId = (s: string) => s as OrganizationId
