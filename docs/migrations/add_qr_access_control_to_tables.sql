-- Migration: Add QR access control to restaurant_tables
-- Purpose: Add toggle to enable/disable table access via QR/URL for security
-- Date: 2026-07-03

-- Add qr_access_enabled column to restaurant_tables
ALTER TABLE restaurant_tables
ADD COLUMN IF NOT EXISTS qr_access_enabled BOOLEAN DEFAULT true NOT NULL;

-- Add a comment to document the column
COMMENT ON COLUMN restaurant_tables.qr_access_enabled IS 'Controls whether the QR code/URL allows access to the menu page. When disabled, shows an error page instead.';

-- Add an index for efficient filtering
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_qr_access ON restaurant_tables(qr_access_enabled);
