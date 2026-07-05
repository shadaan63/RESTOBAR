-- Migration: Fix Overly Permissive RLS Policies
-- Purpose: Replace RLS policies with "WITH CHECK (true)" with proper validation
-- Impact: Fixes 2 security warnings (audit_logs + reservations)
-- Reference: https://supabase.com/docs/guides/database/database-linter?lint=0024_permissive_rls_policy

-- ============================================================================
-- Fix audit_logs: Make INSERT service_role only (system-generated audit logs)
-- ============================================================================

-- Drop the overly permissive policy
DROP POLICY IF EXISTS "System insert audit logs" ON audit_logs;

-- Replace with service_role only policy
-- Audit logs should only be created by the system, not by users
CREATE POLICY "Service role insert audit logs" ON audit_logs
  FOR INSERT TO service_role
  WITH CHECK (true);

COMMENT ON POLICY "Service role insert audit logs" ON audit_logs IS 
  'Audit logs can only be inserted by service_role (system). User-facing roles cannot create audit entries.';

-- ============================================================================
-- Fix reservations: Add proper validation instead of permissive INSERT
-- ============================================================================

-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Public create reservations" ON reservations;

-- Replace with validated policy
-- Ensure reservations have valid data: name, phone, future time, reasonable party size
CREATE POLICY "Public create valid reservations" ON reservations
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    customer_name IS NOT NULL 
    AND length(customer_name) >= 2
    AND length(customer_name) <= 100
    AND phone IS NOT NULL 
    AND length(phone) >= 10
    AND length(phone) <= 20
    AND reservation_time > now()
    AND guests > 0 
    AND guests <= 20
    AND restaurant_id IS NOT NULL
  );

COMMENT ON POLICY "Public create valid reservations" ON reservations IS 
  'Public can create reservations with valid data: name 2-100 chars, phone 10-20 chars, future time, 1-20 guests. Rate limiting enforced at application layer.';
