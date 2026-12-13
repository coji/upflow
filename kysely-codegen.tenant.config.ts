import { defineConfig } from 'kysely-codegen'

export default defineConfig({
  camelCase: true,
  dialect: 'sqlite',
  url: './data/tenant_seed.db',
  outFile: 'app/services/tenant-type.ts',
  overrides: {
    columns: {
      'company_github_users.is_active': '0 | 1',
      'organization_settings.is_active': 'Generated<0 | 1>',
      'pull_requests.state': '"open" | "closed" | "merged"',
      'pull_request_reviews.state':
        '"APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED"',
      'repositories.provider': '"github"',
      'team_memberships.role': '"leader" | "member" | "observer"',
      'organization_settings.language': 'Generated<"en" | "ja">',
      'organization_settings.duration_basis':
        'Generated<"business" | "calendar">',
      'organization_settings.release_detection_method':
        'Generated<"branch" | "tags">',
      'release_streams.detection_method': '"branch" | "tags"',
      'github_raw_data.pull_request': 'ColumnType<unknown, string, string>',
      'github_raw_data.commits': 'ColumnType<unknown, string, string>',
      'github_raw_data.reviews': 'ColumnType<unknown, string, string>',
      'github_raw_data.discussions': 'ColumnType<unknown, string, string>',
      'github_raw_tags.tags': 'ColumnType<unknown, string, string>',
      'github_raw_tag_ranges.commit_shas':
        'ColumnType<unknown, string | null, string | null>',
    },
  },
})
