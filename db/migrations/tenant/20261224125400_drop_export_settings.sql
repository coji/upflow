-- Disable the enforcement of foreign-keys constraints
PRAGMA foreign_keys = off;
-- The table holds a service account private key: overwrite the freed pages with zeros
PRAGMA secure_delete = on;
-- Drop "export_settings" table
DROP TABLE IF EXISTS `export_settings`;
-- Enable back the enforcement of foreign-keys constraints
PRAGMA foreign_keys = on;
