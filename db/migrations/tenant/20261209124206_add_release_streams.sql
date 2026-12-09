-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- Create "release_streams" table
CREATE TABLE `release_streams` (
  `id` text NOT NULL,
  `repository_id` text NOT NULL,
  `name` text NOT NULL,
  `detection_method` text NOT NULL,
  `detection_key` text NOT NULL,
  `path_filter` text NULL,
  `display_order` integer NOT NULL DEFAULT 0,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`),
  CONSTRAINT `release_streams_repository_id_fkey` FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CHECK (`detection_method` IN ('branch', 'tags'))
);
-- Create index "release_streams_repository_id_name_key" to table: "release_streams"
CREATE UNIQUE INDEX `release_streams_repository_id_name_key` ON `release_streams` (`repository_id`, `name`);
-- Move each repository's release detection setting into a "default" stream
INSERT INTO `release_streams` (`id`, `repository_id`, `name`, `detection_method`, `detection_key`, `path_filter`, `display_order`) SELECT lower(hex(randomblob(12))), `id`, 'default', `release_detection_method`, `release_detection_key`, NULL, 0 FROM `repositories`;
-- Create "new_repositories" table
CREATE TABLE `new_repositories` (
  `id` text NOT NULL,
  `integration_id` text NOT NULL,
  `provider` text NOT NULL,
  `owner` text NOT NULL,
  `repo` text NOT NULL,
  `github_installation_id` integer NULL,
  `updated_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  `team_id` text NULL,
  `scan_watermark` text NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `repositories_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE CASCADE ON DELETE SET NULL
);
-- Copy rows from old table "repositories" to new temporary table "new_repositories"
INSERT INTO `new_repositories` (`id`, `integration_id`, `provider`, `owner`, `repo`, `github_installation_id`, `updated_at`, `created_at`, `team_id`, `scan_watermark`) SELECT `id`, `integration_id`, `provider`, `owner`, `repo`, `github_installation_id`, `updated_at`, `created_at`, `team_id`, `scan_watermark` FROM `repositories`;
-- Drop "repositories" table after copying rows
DROP TABLE `repositories`;
-- Rename temporary table "new_repositories" to "repositories"
ALTER TABLE `new_repositories` RENAME TO `repositories`;
-- Create index "repositories_integration_id_owner_repo_key" to table: "repositories"
CREATE UNIQUE INDEX `repositories_integration_id_owner_repo_key` ON `repositories` (`integration_id`, `owner`, `repo`);
-- Create index "repositories_github_installation_id_idx" to table: "repositories"
CREATE INDEX `repositories_github_installation_id_idx` ON `repositories` (`github_installation_id`);
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
