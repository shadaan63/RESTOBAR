-- Fix RLS policy for restaurants table to allow admin/manager updates
-- This allows staff with ADMIN or MANAGER role to update restaurant settings

-- First, check if RLS is enabled on restaurants table
-- If this query returns true, RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' AND tablename = 'restaurants';

-- Option 1: Allow all authenticated users to update restaurants (simplest)
-- Use this if you want any logged-in staff to update restaurant settings
CREATE POLICY "Allow authenticated users to update restaurants"
ON restaurants
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

-- Option 2: Only allow ADMIN and MANAGER roles to update (more secure - RECOMMENDED)
-- Uncomment this and comment out Option 1 if you want role-based access control
/*
CREATE POLICY "Allow admins and managers to update restaurants"
ON restaurants
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM staff
    WHERE staff.auth_user_id = auth.uid()
    AND staff.role IN ('ADMIN', 'MANAGER')
    AND staff.is_active = true
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM staff
    WHERE staff.auth_user_id = auth.uid()
    AND staff.role IN ('ADMIN', 'MANAGER')
    AND staff.is_active = true
  )
);
*/

-- Also ensure SELECT policy exists so staff can read restaurant data
CREATE POLICY IF NOT EXISTS "Allow authenticated users to read restaurants"
ON restaurants
FOR SELECT
TO authenticated
USING (true);

-- Verify the policies were created
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE tablename = 'restaurants'
ORDER BY policyname;

-- If you want to remove old conflicting policies, use this:
-- DROP POLICY IF EXISTS "old_policy_name" ON restaurants;
