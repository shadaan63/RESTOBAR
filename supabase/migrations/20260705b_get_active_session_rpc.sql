-- Migration: Add SECURITY DEFINER RPC to look up a customer's active session
-- Date: 2026-07-05
--
-- Bug fixed: after the previous fix (20260705_create_session_rpc.sql), new
-- devices no longer saw "Failed to create dining session", but they also
-- never reached the menu -- filling the name form just looped back to the
-- name page instead of showing the menu.
--
-- Root cause: src/app/(order)/session/[tableToken]/page.tsx checks whether
-- the visitor already has an active session by querying public.sessions
-- directly with the default (header-less) Supabase client:
--
--   supabase.from('sessions').select('id')
--     .eq('table_id', table.id)
--     .eq('customer_token', customerToken)
--     .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
--     .maybeSingle();
--
-- This relies on the RLS policy "Customer manage own session", which only
-- allows the row to be read when
--   current_setting('request.headers', true)::json ->> 'x-customer-token'
-- matches the row's customer_token. Since this query never sets that
-- header, it always returns 0 rows for a genuine (non-staff) customer, so
-- the page thinks there's no active session and redirects back to the name
-- form every single time, even though the RPC in the previous migration did
-- successfully create the session row.
--
-- Fix: add a SECURITY DEFINER function to perform this lookup without
-- depending on the header-based RLS check, and update the page to call it
-- instead of querying the table directly.

CREATE OR REPLACE FUNCTION public.get_active_session_id(
  p_table_id uuid,
  p_customer_token text
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT id
  FROM sessions
  WHERE table_id = p_table_id
    AND customer_token = p_customer_token
    AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  ORDER BY created_at DESC
  LIMIT 1;
$$;

COMMENT ON FUNCTION public.get_active_session_id(uuid, text) IS
  'Looks up a customer''s active/payment-pending session for a table by their customer_token cookie, bypassing the header-based RLS check on public.sessions so genuine anonymous customers are not blocked.';

GRANT EXECUTE ON FUNCTION public.get_active_session_id(uuid, text) TO anon, authenticated;
