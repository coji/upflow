import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

// GitHub App, webhook and PR title filter code each live in their own folder.
// A new file for one of them belongs in that folder, not at the top of
// app/services where the domains blur together again.
const DOMAIN_FOLDERS: Record<string, string> = {
  'github-app-': 'github-app/',
  'github-installation-': 'github-app/',
  'github-integration-': 'github-app/',
  'github-webhook': 'github-webhook/',
  'pr-title-filter': 'pr-title-filter/',
}

describe('app/services top level', () => {
  const topLevelFiles = readdirSync(join(import.meta.dirname), {
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)

  test.each(Object.entries(DOMAIN_FOLDERS))(
    'files starting with %s go in %s',
    (prefix) => {
      expect(topLevelFiles.filter((name) => name.startsWith(prefix))).toEqual(
        [],
      )
    },
  )
})
