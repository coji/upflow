-- Add column "duration_basis" to table: "organization_settings"
ALTER TABLE `organization_settings` ADD COLUMN `duration_basis` text NOT NULL DEFAULT 'business';
