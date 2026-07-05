-- Fix RLS on restaurants table
-- Audit ref: C1 - Permissive RLS policy allows any authenticated user to modify restaurant data
-- This migration restores admin-only write access

-- Drop the broken permissive policy that allows any authenticated user to update
DROP POLICY IF EXISTS "Allow authenticated users to update restaurants" ON restaurants;

-- Restore scoped admin-only write policy
-- Uses current_staff_role() function (no-arg version from remove_restaurant_id_constraints.sql)
-- Only users with ADMIN role can update restaurant settings
CREATE POLICY "Admin update restaurants" ON restaurants
  FOR UPDATE TO authenticated
  USING (current_staff_role() = 'ADMIN')
  WITH CHECK (current_staff_role() = 'ADMIN');

-- Verify the policy was created successfully
COMMENT ON POLICY "Admin update restaurants" ON restaurants IS 
  'Restricts restaurant updates to ADMIN role only. Created: 2026-07-05. Fixes C1 audit finding.';

-- Documentation for rollback:
-- To rollback, drop the new policy and recreate the old permissive one:
-- DROP POLICY IF EXISTS "Admin update restaurants" ON restaurants;
-- CREATE POLICY "Allow authenticated users to update restaurants" ON restaurants
--   FOR UPDATE TO authenticated
--   USING (true)
--   WITH CHECK (true);
