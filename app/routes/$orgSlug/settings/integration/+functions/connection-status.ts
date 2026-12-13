export type ConnectionStatus =
  | { kind: 'github_app'; accounts: number; suspended: number }
  | { kind: 'reconnect_required' }
  | { kind: 'token' }
  | { kind: 'none' }

/** How the org is connected to GitHub right now, for the status line. */
export function getConnectionStatus(
  integration:
    | { method: 'token' | 'github_app'; hasToken: boolean }
    | undefined,
  links: ReadonlyArray<{ suspendedAt: string | null }>,
): ConnectionStatus {
  if (integration?.method === 'github_app') {
    if (links.length === 0) return { kind: 'reconnect_required' }
    return {
      kind: 'github_app',
      accounts: links.length,
      suspended: links.filter((l) => l.suspendedAt !== null).length,
    }
  }
  if (integration?.hasToken) return { kind: 'token' }
  return { kind: 'none' }
}
