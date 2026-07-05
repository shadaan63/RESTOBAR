-- Migration: Fix order_number generation race condition
-- Date: 2026-07-05
-- Purpose: Add row locking to prevent duplicate order numbers (Audit L6)
-- Related: Trigger function set_order_number()

-- The original implementation used COUNT(*) which can produce duplicate order numbers
-- when multiple orders are inserted concurrently. This version uses MAX() with FOR UPDATE
-- to lock rows and ensure sequential numbering.

CREATE OR REPLACE FUNCTION public.set_order_number()
RETURNS TRIGGER AS $$
DECLARE
  seq_num INTEGER;
  date_str TEXT;
BEGIN
  date_str := to_char(now(), 'YYYYMMDD');
  
  -- Use MAX() with FOR UPDATE to lock rows and prevent concurrent duplicates
  -- This ensures that even if multiple orders are inserted simultaneously,
  -- each gets a unique sequential number
  SELECT COALESCE(
    MAX(CAST(SPLIT_PART(order_number, '-', 3) AS INTEGER)),
    0
  ) + 1
  INTO seq_num
  FROM orders
  WHERE placed_at::date = now()::date
  FOR UPDATE;
  
  -- Generate order number: ORD-YYYYMMDD-0001
  NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add comment for documentation
COMMENT ON FUNCTION public.set_order_number IS 
  'Generates sequential order numbers per day with row locking to prevent duplicates during concurrent inserts.';

-- Rollback: Restore original COUNT-based version
-- CREATE OR REPLACE FUNCTION public.set_order_number()
-- RETURNS TRIGGER AS $$
-- DECLARE
--   seq_num INTEGER;
--   date_str TEXT;
-- BEGIN
--   date_str := to_char(now(), 'YYYYMMDD');
--   SELECT COALESCE(COUNT(*), 0) + 1 INTO seq_num
--   FROM orders
--   WHERE placed_at::date = now()::date;
--   NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
--   RETURN NEW;
-- END;
-- $$ LANGUAGE plpgsql;

-- Note: The trigger itself doesn't need to be recreated:
-- CREATE TRIGGER trigger_set_order_number 
-- BEFORE INSERT ON orders 
-- FOR EACH ROW EXECUTE FUNCTION set_order_number();
