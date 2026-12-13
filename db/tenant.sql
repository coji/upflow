CREATE TABLE `organization_settings` (
  `id` text NOT NULL,
  `release_detection_method` text NOT NULL DEFAULT 'branch',
  `release_detection_key` text NOT NULL DEFAULT 'production',
  `is_active` boolean NOT NULL DEFAULT true,
  `timezone` text NOT NULL DEFAULT 'Asia/Tokyo',
  `language` text NOT NULL DEFAULT 'en',
  `duration_basis` text NOT NULL DEFAULT 'business',
  `updated_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  PRIMARY KEY (`id`)
);
CREATE TABLE `export_settings` (
  `id` text NOT NULL,
  `sheet_id` text NOT NULL,
  `client_email` text NOT NULL,
  `private_key` text NOT NULL,
  `updated_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  PRIMARY KEY (`id`)
);
CREATE TABLE `repositories` (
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
CREATE UNIQUE INDEX `repositories_integration_id_owner_repo_key` ON `repositories` (`integration_id`, `owner`, `repo`);
CREATE INDEX `repositories_github_installation_id_idx` ON `repositories` (`github_installation_id`);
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
CREATE UNIQUE INDEX `release_streams_repository_id_name_key` ON `release_streams` (`repository_id`, `name`);
CREATE TABLE `pull_request_release_streams` (
  `repository_id` text NOT NULL,
  `pull_request_number` integer NOT NULL,
  `release_stream_id` text NOT NULL,
  `released_at` text NULL,
  PRIMARY KEY (`repository_id`, `pull_request_number`, `release_stream_id`),
  CONSTRAINT `pull_request_release_streams_pull_request_fkey` FOREIGN KEY (`pull_request_number`, `repository_id`) REFERENCES `pull_requests` (`number`, `repository_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `pull_request_release_streams_release_stream_id_fkey` FOREIGN KEY (`release_stream_id`) REFERENCES `release_streams` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX `pull_request_release_streams_release_stream_id_idx` ON `pull_request_release_streams` (`release_stream_id`);
CREATE TABLE `repository_installation_memberships` (
  `repository_id` text NOT NULL,
  `installation_id` integer NOT NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `deleted_at` text NULL,
  PRIMARY KEY (`repository_id`, `installation_id`),
  CONSTRAINT `repository_installation_memberships_repository_id_fkey` FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX `repository_installation_memberships_installation_id_idx` ON `repository_installation_memberships` (`installation_id`);
CREATE TABLE `pull_requests` (
  `repo` text NOT NULL,
  `number` integer NOT NULL,
  `source_branch` text NOT NULL,
  `target_branch` text NOT NULL,
  `state` text NOT NULL,
  `author` text NOT NULL,
  `title` text NOT NULL,
  `url` text NOT NULL,
  `first_committed_at` text NULL,
  `pull_request_created_at` text NOT NULL,
  `first_reviewed_at` text NULL,
  `merged_at` text NULL,
  `closed_at` text NULL,
  `released_at` text NULL,
  `coding_time` real NULL,
  `pickup_time` real NULL,
  `review_time` real NULL,
  `deploy_time` real NULL,
  `total_time` real NULL,
  `repository_id` text NOT NULL,
  `updated_at` text NULL,
  `additions` integer NULL,
  `deletions` integer NULL,
  `changed_files` integer NULL,
  `complexity` text NULL,
  `complexity_reason` text NULL,
  `risk_areas` text NULL,
  `classified_at` text NULL,
  `classifier_model` text NULL,
  `is_draft` integer NOT NULL DEFAULT 0,
  `pr_type` text NULL CHECK (`pr_type` IS NULL OR `pr_type` IN ('release', 'template-merge', 'dependency', 'normal')),
  `pr_type_warning` text NULL CHECK (`pr_type_warning` IS NULL OR `pr_type_warning` IN ('signal-conflict')),
  PRIMARY KEY (`number`, `repository_id`),
  CONSTRAINT `pull_requests_repository_id_fkey` FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX `pull_requests_merged_at_idx` ON `pull_requests` (`merged_at`);
CREATE TABLE `pull_request_reviews` (
  `id` text NOT NULL,
  `pull_request_number` integer NOT NULL,
  `repository_id` text NOT NULL,
  `reviewer` text NOT NULL,
  `state` text NOT NULL,
  `submitted_at` text NOT NULL,
  `url` text NOT NULL,
  CONSTRAINT `pull_request_reviews_pk` PRIMARY KEY (`id`),
  CONSTRAINT `pull_request_reviews_pr_fkey` FOREIGN KEY (`pull_request_number`, `repository_id`) REFERENCES `pull_requests` (`number`, `repository_id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX `pull_request_reviews_pr_idx` ON `pull_request_reviews` (`pull_request_number`, `repository_id`);
CREATE TABLE `pull_request_reviewers` (
  `pull_request_number` integer NOT NULL,
  `repository_id` text NOT NULL,
  `reviewer` text NOT NULL,
  `requested_at` text NULL,
  CONSTRAINT `pull_request_reviewers_pk` PRIMARY KEY (`pull_request_number`, `repository_id`, `reviewer`),
  CONSTRAINT `pull_request_reviewers_pr_fkey` FOREIGN KEY (`pull_request_number`, `repository_id`) REFERENCES `pull_requests` (`number`, `repository_id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE `teams` (
  `id` text NOT NULL,
  `name` text NOT NULL,
  `display_order` integer NOT NULL DEFAULT 0,
  `personal_limit` integer NOT NULL DEFAULT 2,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  PRIMARY KEY (`id`)
);
CREATE UNIQUE INDEX `teams_name_key` ON `teams` (`name`);
CREATE TABLE `team_memberships` (
  `id` text NOT NULL,
  `team_id` text NOT NULL,
  `login` text NOT NULL COLLATE NOCASE,
  `role` text NOT NULL CHECK (`role` IN ('leader', 'member', 'observer')),
  `effective_from` text NULL,
  `effective_to` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`),
  CONSTRAINT `team_memberships_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams` (`id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX `team_memberships_login_idx` ON `team_memberships` (`login`);
CREATE INDEX `team_memberships_team_id_idx` ON `team_memberships` (`team_id`);
CREATE TABLE `github_raw_data` (
  `repository_id` text NOT NULL,
  `pull_request_number` integer NOT NULL,
  `pull_request` text NOT NULL,
  `commits` text NOT NULL,
  `reviews` text NOT NULL,
  `discussions` text NOT NULL,
  `timeline_items` text NULL,
  `updated_at` text NULL,
  `fetched_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  `processed_at` text NULL,
  PRIMARY KEY (`repository_id`, `pull_request_number`),
  CONSTRAINT `github_raw_data_repository_id_fkey`
    FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE `github_raw_tags` (
  `repository_id` text NOT NULL,
  `tags` text NOT NULL,
  `fetched_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  PRIMARY KEY (`repository_id`),
  CONSTRAINT `github_raw_tags_repository_id_fkey`
    FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE `github_raw_tag_ranges` (
  `repository_id` text NOT NULL,
  `base_sha` text NOT NULL,
  `head_sha` text NOT NULL,
  `commit_shas` text NULL,
  `fetched_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`repository_id`, `base_sha`, `head_sha`),
  CONSTRAINT `github_raw_tag_ranges_repository_id_fkey`
    FOREIGN KEY (`repository_id`) REFERENCES `repositories` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE `pull_request_feedbacks` (
  `pull_request_number` integer NOT NULL,
  `repository_id` text NOT NULL,
  `original_complexity` text,
  `corrected_complexity` text NOT NULL,
  `reason` text,
  `feedback_by` text,
  `feedback_by_login` text,
  `created_at` text NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  `updated_at` text NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  PRIMARY KEY (`pull_request_number`, `repository_id`),
  FOREIGN KEY (`pull_request_number`, `repository_id`) REFERENCES `pull_requests` (`number`, `repository_id`) ON DELETE CASCADE
);
CREATE TABLE `company_github_users` (
  `user_id` text NULL,
  `login` text NOT NULL,
  `github_user_id` integer NULL,
  `display_name` text NOT NULL,
  `type` text NULL,
  `is_active` integer NOT NULL DEFAULT 0,
  `last_activity_at` text NULL,
  `updated_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  PRIMARY KEY (`login`)
);
CREATE TABLE `pr_title_filters` (
  `id` text NOT NULL,
  `target` text NOT NULL DEFAULT 'title',
  `pattern` text NOT NULL,
  `normalized_pattern` text NOT NULL,
  `is_enabled` integer NOT NULL DEFAULT 1,
  `created_by` text NOT NULL,
  `updated_by` text NOT NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  `updated_at` text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (`id`),
  CHECK (`target` IN ('title', 'branch'))
);
CREATE UNIQUE INDEX `pr_title_filters_target_normalized_pattern_key` ON `pr_title_filters` (`target`, `normalized_pattern`);
CREATE INDEX `pr_title_filters_is_enabled_idx` ON `pr_title_filters` (`is_enabled`);
