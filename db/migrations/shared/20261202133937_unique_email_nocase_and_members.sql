-- Create index "members_organization_id_user_id_key" to table: "members"
CREATE UNIQUE INDEX `members_organization_id_user_id_key` ON `members` (`organization_id`, `user_id`);
-- Recreate index "users_email_key" as case-insensitive (Atlas does not diff index collation)
DROP INDEX IF EXISTS `users_email_key`;
CREATE UNIQUE INDEX `users_email_key` ON `users` (`email` COLLATE NOCASE);
