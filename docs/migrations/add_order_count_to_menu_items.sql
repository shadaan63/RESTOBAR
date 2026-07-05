-- Migration: Add order_count field to menu_items table
-- Purpose: Track how many times each dish has been ordered
-- Date: 2026-07-02

-- Add order_count column to menu_items table
ALTER TABLE menu_items
ADD COLUMN IF NOT EXISTS order_count INTEGER DEFAULT 0 NOT NULL;

-- Add an index on order_count for efficient sorting
CREATE INDEX IF NOT EXISTS idx_menu_items_order_count ON menu_items(order_count DESC);

-- Create a function to increment order_count atomically
CREATE OR REPLACE FUNCTION increment_menu_item_order_count(
  item_id UUID,
  quantity_to_add INTEGER
)
RETURNS VOID AS $$
BEGIN
  UPDATE menu_items
  SET order_count = order_count + quantity_to_add
  WHERE id = item_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Optionally: Backfill order_count from existing order_items data
UPDATE menu_items
SET order_count = (
  SELECT COALESCE(SUM(oi.quantity), 0)
  FROM order_items oi
  WHERE oi.menu_item_id = menu_items.id
);

-- Add a comment to document the column
COMMENT ON COLUMN menu_items.order_count IS 'Tracks the total number of times this item has been ordered';
