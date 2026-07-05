-- Migration: Remove restaurant_id constraints and columns to simplify to a single-restaurant architecture.
-- Date: 2026-07-04

-- 1. Drop dependent policies first
DROP POLICY IF EXISTS "Admin/Manager edit tables" ON restaurant_tables;
DROP POLICY IF EXISTS "Admin manage staff" ON staff;
DROP POLICY IF EXISTS "Staff read other staff" ON staff;
DROP POLICY IF EXISTS "Admin/Manager manage categories" ON categories;
DROP POLICY IF EXISTS "Staff manage menu items" ON menu_items;
DROP POLICY IF EXISTS "Staff manage sessions" ON sessions;
DROP POLICY IF EXISTS "Staff manage orders" ON orders;
DROP POLICY IF EXISTS "Staff manage order items" ON order_items;
DROP POLICY IF EXISTS "Cashier/Admin manage payments" ON payments;
DROP POLICY IF EXISTS "Staff manage reservations" ON reservations;
DROP POLICY IF EXISTS "Admin view audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Admin write restaurants" ON restaurants;

-- 2. Drop foreign key constraints on restaurant_id
ALTER TABLE restaurant_tables DROP CONSTRAINT IF EXISTS restaurant_tables_restaurant_id_fkey;
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_restaurant_id_fkey;
ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_restaurant_id_fkey;
ALTER TABLE menu_items DROP CONSTRAINT IF EXISTS menu_items_restaurant_id_fkey;
ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_restaurant_id_fkey;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_restaurant_id_fkey;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_restaurant_id_fkey;
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_restaurant_id_fkey;
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_restaurant_id_fkey;

-- 3. Drop the restaurant_id columns from all tables
ALTER TABLE restaurant_tables DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE staff DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE categories DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE menu_items DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE sessions DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE orders DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE payments DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE reservations DROP COLUMN IF EXISTS restaurant_id;
ALTER TABLE audit_logs DROP COLUMN IF EXISTS restaurant_id;

-- 4. Re-define the current_staff_role helper function to not require restaurant_id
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
    AND is_active = true;
  RETURN role_val;
END;
$function$;

-- 5. Recreate RLS policies with simplified single-restaurant context
-- restaurant_tables
CREATE POLICY "Admin/Manager edit tables" ON restaurant_tables
  FOR ALL TO public USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role]));

-- staff
CREATE POLICY "Admin manage staff" ON staff
  FOR ALL TO public USING (current_staff_role() = 'ADMIN'::staff_role);

CREATE POLICY "Staff read other staff" ON staff
  FOR SELECT TO public USING (current_staff_role() IS NOT NULL);

-- categories
CREATE POLICY "Admin/Manager manage categories" ON categories
  FOR ALL TO public USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role]));

-- menu_items
CREATE POLICY "Staff manage menu items" ON menu_items
  FOR ALL TO public USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role]));

-- sessions
CREATE POLICY "Staff manage sessions" ON sessions
  FOR ALL TO public USING (current_staff_role() IS NOT NULL);

-- orders
CREATE POLICY "Staff manage orders" ON orders
  FOR ALL TO public USING (current_staff_role() IS NOT NULL);

-- order_items
CREATE POLICY "Staff manage order items" ON order_items
  FOR ALL TO public USING (current_staff_role() IS NOT NULL);

-- payments
CREATE POLICY "Cashier/Admin manage payments" ON payments
  FOR ALL TO public USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'CASHIER'::staff_role, 'MANAGER'::staff_role]));

-- reservations
CREATE POLICY "Staff manage reservations" ON reservations
  FOR ALL TO public USING (current_staff_role() IS NOT NULL);

-- audit_logs
CREATE POLICY "Admin view audit logs" ON audit_logs
  FOR ALL TO public USING (current_staff_role() = 'ADMIN'::staff_role);

-- restaurants
CREATE POLICY "Admin write restaurants" ON restaurants
  FOR ALL TO public USING (current_staff_role() = 'ADMIN'::staff_role);

-- 6. Drop obsolete parameterized current_staff_role function
DROP FUNCTION IF EXISTS public.current_staff_role(uuid);

-- 7. Redefine set_order_number trigger function to remove restaurant_id dependency
CREATE OR REPLACE FUNCTION public.set_order_number()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  seq_num INTEGER;
  date_str TEXT;
BEGIN
  date_str := to_char(now(), 'YYYYMMDD');
  
  SELECT COALESCE(COUNT(*), 0) + 1 INTO seq_num
  FROM orders
  WHERE placed_at::date = now()::date;
  
  NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
  RETURN NEW;
END;
$function$;
