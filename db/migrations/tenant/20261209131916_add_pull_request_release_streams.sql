-- Create "pull_request_release_streams" table
CREATE TABLE `pull_request_release_streams` (
  `repository_id` text NOT NULL,
  `pull_request_number` integer NOT NULL,
  `release_stream_id` text NOT NULL,
  `released_at` text NULL,
  PRIMARY KEY (`repository_id`, `pull_request_number`, `release_stream_id`),
  CONSTRAINT `pull_request_release_streams_release_stream_id_fkey` FOREIGN KEY (`release_stream_id`) REFERENCES `release_streams` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `pull_request_release_streams_pull_request_fkey` FOREIGN KEY (`pull_request_number`, `repository_id`) REFERENCES `pull_requests` (`number`, `repository_id`) ON UPDATE CASCADE ON DELETE CASCADE
);
-- Create index "pull_request_release_streams_release_stream_id_idx" to table: "pull_request_release_streams"
CREATE INDEX `pull_request_release_streams_release_stream_id_idx` ON `pull_request_release_streams` (`release_stream_id`);
