-- Migration: Add SECURITY DEFINER RPC for customer session creation
-- Date: 2026-07-05
--
-- Bug fixed: "Failed to create dining session. Please try again." shown to
-- brand-new/anonymous devices scanning a table QR code, while devices that had
-- previously logged into /portal (as staff) worked fine.
--
-- Root cause: src/actions/create-session.ts inserted directly into
-- public.sessions relying on the RLS policy "Customer manage own session",
-- which only allows the insert when
--   current_setting('request.headers', true)::json ->> 'x-customer-token'
-- matches the row's customer_token. That header-based check is unreliable for
-- first-time anonymous visitors. The bug was masked on staff devices only
-- because the separate "Staff manage sessions" policy
-- (current_staff_role(restaurant_id) IS NOT NULL) let those requests bypass
-- the header check entirely whenever the browser also had a valid staff
-- Supabase auth cookie (e.g. from /portal login) -- which is unrelated to the
-- actual customer flow and gave a false impression that things worked.
--
-- Fix: move the table lookup + active-session reuse + insert into a single
-- SECURITY DEFINER function, so a first-time customer request no longer
-- depends on the fragile custom-header RLS check to create their session.

CREATE OR REPLACE FUNCTION public.create_customer_session(
  p_qr_token text,
  p_customer_name text,
  p_customer_token text
)
RETURNS TABLE (
  session_id uuid,
  out_customer_token text,
  out_table_id uuid,
  out_table_number integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_table restaurant_tables%ROWTYPE;
  v_existing sessions%ROWTYPE;
  v_new_session_id uuid;
BEGIN
  IF p_customer_name IS NULL OR length(trim(p_customer_name)) < 2 OR length(p_customer_name) > 30 THEN
    RAISE EXCEPTION 'INVALID_NAME';
  END IF;

  SELECT * INTO v_table
  FROM restaurant_tables
  WHERE qr_token = p_qr_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_TABLE_TOKEN';
  END IF;

  IF v_table.qr_access_enabled IS FALSE THEN
    RAISE EXCEPTION 'QR_ACCESS_DISABLED';
  END IF;

  IF v_table.status = 'MAINTENANCE' THEN
    RAISE EXCEPTION 'TABLE_MAINTENANCE';
  END IF;

  -- Reuse an already-active session on this table if one exists
  SELECT * INTO v_existing
  FROM sessions
  WHERE table_id = v_table.id
    AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF v_table.status <> 'OCCUPIED' THEN
      UPDATE restaurant_tables
      SET status = 'OCCUPIED', occupied_since = now()
      WHERE id = v_table.id;
    END IF;

    RETURN QUERY SELECT v_existing.id, v_existing.customer_token, v_table.id, v_table.table_number;
    RETURN;
  END IF;

  INSERT INTO sessions (
    restaurant_id, table_id, customer_name, customer_token, status, total_amount, table_number
  ) VALUES (
    v_table.restaurant_id, v_table.id, p_customer_name, p_customer_token, 'ACTIVE', 0.00, v_table.table_number
  )
  RETURNING id INTO v_new_session_id;

  UPDATE restaurant_tables
  SET status = 'OCCUPIED', occupied_since = now()
  WHERE id = v_table.id;

  RETURN QUERY SELECT v_new_session_id, p_customer_token, v_table.id, v_table.table_number;
END;
$$;

COMMENT ON FUNCTION public.create_customer_session(text, text, text) IS
  'Creates (or reuses) a customer dining session for a table QR token. Runs as SECURITY DEFINER so first-time anonymous customers do not depend on the request-header based RLS check on public.sessions.';

-- Allow both anonymous customers and logged-in staff to call this
GRANT EXECUTE ON FUNCTION public.create_customer_session(text, text, text) TO anon, authenticated;
