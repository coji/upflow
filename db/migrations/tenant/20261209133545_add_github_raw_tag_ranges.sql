-- Create "github_raw_tag_ranges" table
CREATE TABLE `github_raw_tag_ranges` (
  `repository_id` text NOT NULL,
  `base_sha` text NOT NULL,
  `head_sha` text NOT NULL,
  `commit_shas` text NULL,
  `fetched_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`repository_id`, `base_sha`, `head_sha`),
  CONSTRAINT `github_raw_tag_ranges_repository_id_fkey` FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
