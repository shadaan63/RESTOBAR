-- Migration: Rename restaurants table to settings and create an updatable view for backward compatibility.
-- Date: 2026-07-04

-- 1. Rename the table
ALTER TABLE restaurants RENAME TO settings;

-- 2. Create an updatable view for backward compatibility with frontend queries
CREATE OR REPLACE VIEW restaurants AS SELECT * FROM settings;

-- 3. Grant table access permissions on the restaurants view to API roles
GRANT ALL ON TABLE restaurants TO postgres, authenticated, anon, service_role;
