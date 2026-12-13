/**
 * Words a timezone can be found by, besides its id: each place in it, with
 * underscores read as spaces (`America/New_York` → `America`, `New York`).
 */
export function timezoneKeywords(timezone: string): string[] {
  return timezone.split('/').map((part) => part.replaceAll('_', ' '))
}
