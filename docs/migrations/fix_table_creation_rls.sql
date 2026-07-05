-- Migration: Fix Table Creation RLS Policy Issue
-- Date: 2026-07-04
-- Purpose: Ensure proper RLS policies for table creation and verify current_staff_role function

-- 1. First, let's verify the current_staff_role function exists and is correct
-- Run this to check if the function works:
-- SELECT current_staff_role();

-- 2. Check if RLS is enabled on restaurant_tables
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' AND tablename = 'restaurant_tables';

-- 3. Check existing policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'restaurant_tables';

-- 4. Verify your staff record exists and is active
-- Replace 'your-auth-user-id' with your actual auth.uid()
-- You can get your auth.uid() by running: SELECT auth.uid();
-- SELECT * FROM staff WHERE auth_user_id = auth.uid();

-- 5. If the policy doesn't exist or is incorrect, recreate it
DROP POLICY IF EXISTS "Admin/Manager edit tables" ON restaurant_tables;

CREATE POLICY "Admin/Manager edit tables" ON restaurant_tables
  FOR ALL 
  TO authenticated
  USING (
    current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role])
  )
  WITH CHECK (
    current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role])
  );

-- 6. Also ensure the public read policy exists for SELECT operations
DROP POLICY IF EXISTS "Public read restaurant tables" ON restaurant_tables;

CREATE POLICY "Public read restaurant tables" ON restaurant_tables
  FOR SELECT 
  USING (true);

-- 7. Grant necessary permissions to authenticated users
GRANT ALL ON restaurant_tables TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 8. Verify the current_staff_role function is correct
CREATE OR REPLACE FUNCTION public.current_staff_role()
 RETURNS staff_role
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  role_val staff_role;
BEGIN
  SELECT role INTO role_val
  FROM staff
  WHERE auth_user_id = auth.uid()
    AND is_active = true
  LIMIT 1;
  RETURN role_val;
END;
$function$;

-- 9. Test query to verify your staff role (run this to debug)
-- SELECT 
--   auth.uid() as my_auth_id,
--   current_staff_role() as my_role,
--   s.full_name,
--   s.email,
--   s.role as staff_role,
--   s.is_active
-- FROM staff s
-- WHERE s.auth_user_id = auth.uid();

-- TROUBLESHOOTING STEPS:
-- If you still get the RLS error after running this migration:
-- 
-- 1. Verify you are logged in:
--    SELECT auth.uid(); -- Should return your user ID, not NULL
--
-- 2. Verify your staff record exists:
--    SELECT * FROM staff WHERE auth_user_id = auth.uid();
--
-- 3. Verify your staff role:
--    SELECT current_staff_role(); -- Should return 'ADMIN' or 'MANAGER'
--
-- 4. If you don't have a staff record, create one:
--    INSERT INTO staff (auth_user_id, full_name, email, role, is_active)
--    VALUES (auth.uid(), 'Your Name', 'your@email.com', 'ADMIN', true);
--
-- 5. If you're testing locally and don't have a user, you can temporarily
--    create a more permissive policy for development (NOT for production):
--    -- DROP POLICY IF EXISTS "Dev: Allow all authenticated" ON restaurant_tables;
--    -- CREATE POLICY "Dev: Allow all authenticated" ON restaurant_tables
--    --   FOR ALL TO authenticated USING (true) WITH CHECK (true);
