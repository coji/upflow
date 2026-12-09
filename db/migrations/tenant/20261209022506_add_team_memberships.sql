-- Create "team_memberships" table
CREATE TABLE `team_memberships` (
  `id` text NOT NULL,
  `team_id` text NOT NULL,
  `login` text NOT NULL COLLATE NOCASE,
  `role` text NOT NULL,
  `effective_from` text NULL,
  `effective_to` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`),
  CONSTRAINT `team_memberships_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CHECK (`role` IN ('leader', 'member', 'observer'))
);
-- Create index "team_memberships_login_idx" to table: "team_memberships"
CREATE INDEX `team_memberships_login_idx` ON `team_memberships` (`login`);
-- Create index "team_memberships_team_id_idx" to table: "team_memberships"
CREATE INDEX `team_memberships_team_id_idx` ON `team_memberships` (`team_id`);
