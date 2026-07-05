-- Migration: Add search_path to Phase 2 functions for security hardening
-- Purpose: Prevent search_path manipulation attacks on SECURITY DEFINER functions
-- Impact: All Phase 2 functions now have explicit search_path = public
-- Reference: https://www.postgresql.org/docs/current/sql-createfunction.html#SQL-CREATEFUNCTION-SECURITY

-- Fix increment_session_total (already has SECURITY DEFINER, add search_path)
CREATE OR REPLACE FUNCTION increment_session_total(p_session_id uuid, p_amount numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE sessions
  SET total_amount = COALESCE(total_amount, 0) + p_amount
  WHERE id = p_session_id;
END;
$$;

-- Fix increment_review (already has SECURITY DEFINER, add search_path)
CREATE OR REPLACE FUNCTION increment_review(star integer)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.reviews
  SET count = count + 1
  WHERE id = star;
$$;

-- Fix set_order_number (trigger function - add SECURITY DEFINER and search_path)
CREATE OR REPLACE FUNCTION set_order_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  seq_num INTEGER;
  date_str TEXT;
BEGIN
  date_str := to_char(now(), 'YYYYMMDD');
  
  SELECT COALESCE(COUNT(*), 0) + 1 INTO seq_num
  FROM orders
  WHERE restaurant_id = NEW.restaurant_id
    AND placed_at::date = now()::date;
  
  NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION increment_session_total IS 
  'Atomically increments session total_amount. Used to prevent race conditions during order placement.';

COMMENT ON FUNCTION increment_review IS 
  'Atomically increments review counter for a given star rating. Used by customer feedback system.';

COMMENT ON FUNCTION set_order_number IS 
  'Trigger function to auto-generate order numbers in format ORD-YYYYMMDD-NNNN. Executes before INSERT on orders table.';
