-- Migration: Harden Function Security - Fix search_path + Revoke anon EXECUTE
-- Purpose: (1) Add SET search_path to remaining functions to prevent manipulation attacks
--          (2) Revoke anon EXECUTE from all SECURITY DEFINER functions
-- Impact: Fixes 23 security warnings (5 search_path + 18 anon executable)
-- Reference: https://supabase.com/docs/guides/database/database-linter

-- ============================================================================
-- PART 1: Add search_path to 5 remaining functions
-- ============================================================================

-- Fix update_updated_at_column (trigger function)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Fix prevent_table_free_without_payment (trigger function)
CREATE OR REPLACE FUNCTION prevent_table_free_without_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only enforce for status changes TO 'FREE'
  IF NEW.status = 'FREE' AND OLD.status = 'OCCUPIED' THEN
    -- Check if there's an active/pending session for this table
    IF EXISTS (
      SELECT 1 FROM sessions
      WHERE table_id = NEW.id
        AND status IN ('ACTIVE', 'PAYMENT_PENDING')
    ) THEN
      -- Check if a successful payment exists for the session
      IF NOT EXISTS (
        SELECT 1 FROM payments p
        JOIN sessions s ON s.id = p.session_id
        WHERE s.table_id = NEW.id
          AND s.status IN ('ACTIVE', 'PAYMENT_PENDING')
          AND p.status = 'SUCCESS'
      ) THEN
        RAISE EXCEPTION 'Cannot free table without payment for active session';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Fix set_qr_token (trigger function)
CREATE OR REPLACE FUNCTION set_qr_token()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.qr_token IS NULL OR NEW.qr_token = '' THEN
    NEW.qr_token = encode(gen_random_bytes(16), 'hex');
  END IF;
  RETURN NEW;
END;
$$;

-- Fix protect_audit_logs (trigger function)
CREATE OR REPLACE FUNCTION protect_audit_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable. Cannot update or delete.';
END;
$$;

-- Fix is_active_customer_session (used in RLS policies)
CREATE OR REPLACE FUNCTION is_active_customer_session(session_id uuid, token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM sessions 
    WHERE id = session_id 
      AND customer_token = token 
      AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  );
END;
$$;

-- ============================================================================
-- PART 2: Revoke anon EXECUTE from all functions, grant to authenticated only
-- ============================================================================

-- Revoke default public EXECUTE on all functions in public schema
-- This prevents anon role from calling any SECURITY DEFINER functions via RPC
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM public;

-- Grant EXECUTE to authenticated for functions that need it
-- (Trigger functions don't need explicit grants - they execute automatically)

-- Auth/session helper functions (used by RLS policies and actions)
GRANT EXECUTE ON FUNCTION current_staff_role() TO authenticated;
GRANT EXECUTE ON FUNCTION current_staff_role(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION is_active_customer_session(uuid, text) TO authenticated;

-- Customer-facing functions (used in customer actions)
GRANT EXECUTE ON FUNCTION increment_session_total(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION increment_review(integer) TO authenticated;

-- Staff-facing functions (used in admin/staff actions)
GRANT EXECUTE ON FUNCTION set_table_occupied(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_popular_dishes(integer) TO authenticated;

-- Note: The following functions are TRIGGER functions and don't need explicit grants:
-- - set_order_number() (trigger on orders)
-- - update_updated_at_column() (trigger on multiple tables)
-- - prevent_table_free_without_payment() (trigger on restaurant_tables)
-- - set_qr_token() (trigger on restaurant_tables)
-- - protect_audit_logs() (trigger on audit_logs)

-- ============================================================================
-- Comments for documentation
-- ============================================================================

COMMENT ON FUNCTION update_updated_at_column IS 
  'Trigger function that automatically updates updated_at timestamp. Security hardened with search_path.';

COMMENT ON FUNCTION prevent_table_free_without_payment IS 
  'Trigger function that prevents freeing occupied tables without payment. Security hardened with search_path.';

COMMENT ON FUNCTION set_qr_token IS 
  'Trigger function that generates QR token for tables if not provided. Security hardened with search_path.';

COMMENT ON FUNCTION protect_audit_logs IS 
  'Trigger function that makes audit logs immutable. Security hardened with search_path.';

COMMENT ON FUNCTION is_active_customer_session IS 
  'Checks if a session is active for a given customer token. Used in RLS policies. Security hardened with search_path.';
