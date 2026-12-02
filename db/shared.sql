CREATE TABLE `users` (
  `id` text NOT NULL,
  `name` text NOT NULL,
  `email` text NOT NULL,
  `email_verified` boolean NOT NULL,
  `image` text NULL,
  `role` text NOT NULL,
  `banned` boolean NULL,
  `ban_reason` text NULL,
  `ban_expires` datetime NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`)
);
CREATE UNIQUE INDEX `users_email_key` ON `users` (`email` COLLATE NOCASE);
CREATE TABLE `organizations` (
  `id` text NOT NULL,
  `name` text NOT NULL,
  `slug` text NOT NULL,
  `logo` text NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  `metadata` text NULL,
  PRIMARY KEY (`id`)
);
CREATE UNIQUE INDEX `organizations_slug_key` ON `organizations` (`slug`);
CREATE TABLE `sessions` (
  `id` text NOT NULL,
  `expires_at` datetime NOT NULL,
  `token` text NOT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  `ip_address` text NULL,
  `user_agent` text NULL,
  `user_id` text NOT NULL,
  `impersonated_by` text NULL,
  `active_organization_id` text NULL,
  `active_team_id` text NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX `sessions_token_key` ON `sessions` (`token`);
CREATE TABLE `accounts` (
  `id` text NOT NULL,
  `account_id` text NOT NULL,
  `provider_id` text NOT NULL,
  `user_id` text NOT NULL,
  `access_token` text NULL,
  `refresh_token` text NULL,
  `id_token` text NULL,
  `access_token_expires_at` datetime NULL,
  `refresh_token_expires_at` datetime NULL,
  `scope` text NULL,
  `password` text NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `accounts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE `verifications` (
  `id` text NOT NULL,
  `identifier` text NOT NULL,
  `value` text NOT NULL,
  `expires_at` datetime NOT NULL,
  `created_at` datetime NULL,
  `updated_at` datetime NULL,
  PRIMARY KEY (`id`)
);
CREATE TABLE `members` (
  `id` text NOT NULL,
  `organization_id` text NOT NULL,
  `user_id` text NOT NULL,
  `role` text NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `members_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX `members_organization_id_user_id_key` ON `members` (`organization_id`, `user_id`);
CREATE TABLE `invitations` (
  `id` text NOT NULL,
  `organization_id` text NOT NULL,
  `email` text NOT NULL,
  `role` text NULL,
  `status` text NOT NULL,
  `expires_at` datetime NOT NULL,
  `inviter_id` text NOT NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  `team_id` text NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `invitations_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `invitations_inviter_id_fkey` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `invitations_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE CASCADE ON DELETE SET NULL
);
CREATE TABLE `teams` (
  `id` text NOT NULL,
  `member_count` integer NOT NULL DEFAULT 0,
  `name` text NOT NULL,
  `organization_id` text NOT NULL,
  `created_at` date NOT NULL,
  `updated_at` date NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `teams_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX `teams_organization_id_idx` ON `teams` (`organization_id`);
CREATE TABLE `team_members` (
  `id` text NOT NULL,
  `membership_key` text NULL,
  `team_id` text NOT NULL,
  `user_id` text NOT NULL,
  `created_at` date NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `team_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `team_members_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX `team_members_membership_key_key` ON `team_members` (`membership_key`);
CREATE INDEX `team_members_team_id_idx` ON `team_members` (`team_id`);
CREATE INDEX `team_members_user_id_idx` ON `team_members` (`user_id`);
CREATE TABLE `integrations` (
  `id` text NOT NULL,
  `organization_id` text NOT NULL,
  `provider` text NOT NULL DEFAULT 'github',
  `method` text NOT NULL DEFAULT 'token',
  `private_token` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`),
  CONSTRAINT `integrations_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX `integrations_organization_id_key` ON `integrations` (`organization_id`);
CREATE TABLE `github_app_links` (
  `organization_id` text NOT NULL,
  `installation_id` integer NOT NULL,
  `github_account_id` integer NOT NULL,
  `github_org` text NOT NULL,
  `github_account_type` text NULL,
  `app_repository_selection` text NOT NULL DEFAULT 'all',
  `suspended_at` text NULL,
  `membership_initialized_at` text NULL,
  `deleted_at` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`organization_id`, `installation_id`),
  CONSTRAINT `github_app_links_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX `github_app_links_installation_id_key` ON `github_app_links` (`installation_id`);
CREATE INDEX `github_app_links_github_account_id_idx` ON `github_app_links` (`github_account_id`);
CREATE TABLE `github_app_link_events` (
  `id` integer NOT NULL,
  `organization_id` text NOT NULL,
  `installation_id` integer NOT NULL,
  `event_type` text NOT NULL,
  `source` text NOT NULL,
  `status` text NOT NULL,
  `details_json` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`)
);
CREATE INDEX `github_app_link_events_org_created_idx` ON `github_app_link_events` (`organization_id`, `created_at`);
CREATE INDEX `github_app_link_events_installation_idx` ON `github_app_link_events` (`installation_id`);
CREATE INDEX `github_app_link_events_event_type_idx` ON `github_app_link_events` (`event_type`);
CREATE TABLE `github_app_install_states` (
  `id` text NOT NULL,
  `organization_id` text NOT NULL,
  `nonce` text NOT NULL,
  `created_by_user_id` text NULL,
  `claimed_by_user_id` text NULL,
  `claimed_at` text NULL,
  `intent_kind` text NOT NULL DEFAULT 'direct' CHECK (`intent_kind` IN ('direct', 'handoff', 'legacy')),
  `expires_at` text NOT NULL,
  `consumed_at` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`),
  CONSTRAINT `github_app_install_states_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX `github_app_install_states_nonce_key` ON `github_app_install_states` (`nonce`);
CREATE TABLE `bootstrap_markers` (
  `key` text NOT NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`key`)
);
