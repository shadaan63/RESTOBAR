-- Migration: Fix Auth RLS Init Plan performance issue in current_staff_role()
-- Purpose: Wrap auth.uid() with subquery to prevent InitPlan execution on every row
-- Impact: Significantly improves RLS policy performance when auth.uid() is used
-- Reference: https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select

-- Fix the single-argument version (no restaurant_id parameter)
CREATE OR REPLACE FUNCTION current_staff_role()
RETURNS staff_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  role_val staff_role;
BEGIN
  -- Wrap auth.uid() in subquery to prevent Auth RLS Init Plan issue
  SELECT role INTO role_val
  FROM staff
  WHERE auth_user_id = (SELECT auth.uid())
    AND is_active = true
  LIMIT 1;
  RETURN role_val;
END;
$$;

-- Fix the two-argument version (with restaurant_id parameter)
CREATE OR REPLACE FUNCTION current_staff_role(rest_id uuid)
RETURNS staff_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  role_val staff_role;
BEGIN
  -- Wrap auth.uid() in subquery to prevent Auth RLS Init Plan issue
  SELECT role INTO role_val
  FROM staff
  WHERE auth_user_id = (SELECT auth.uid())
    AND restaurant_id = rest_id
    AND is_active = true;
  RETURN role_val;
END;
$$;

COMMENT ON FUNCTION current_staff_role() IS 
  'Returns the role of the currently authenticated staff member. Optimized to prevent Auth RLS Init Plan performance issue.';

COMMENT ON FUNCTION current_staff_role(uuid) IS 
  'Returns the role of the currently authenticated staff member for a specific restaurant. Optimized to prevent Auth RLS Init Plan performance issue.';
