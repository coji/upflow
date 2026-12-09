export const RESERVED_SLUGS = new Set([
  'admin',
  'login',
  'logout',
  'api',
  'resources',
  'healthcheck',
  'no-org',
  'sign-in',
  'sign-up',
  'settings',
])

export const isReservedSlug = (slug: string): boolean => {
  return RESERVED_SLUGS.has(slug.toLowerCase())
}
