-- ============================================================================
-- RESTAURANT MANAGEMENT SYSTEM - UNIFIED SETUP SQL
-- Target: Supabase / PostgreSQL 15+
-- Version: 2.0 (Integrated Security, Performance & Integrity Fixes)
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. ENUMS INITIALIZATION
-- ============================================================================
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'table_status') THEN
    CREATE TYPE table_status AS ENUM ('FREE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE');
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE order_status AS ENUM ('PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'session_status') THEN
    CREATE TYPE session_status AS ENUM ('ACTIVE', 'PAYMENT_PENDING', 'COMPLETED', 'ARCHIVED');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method') THEN
    CREATE TYPE payment_method AS ENUM ('CASH', 'UPI', 'CARD');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'reservation_status') THEN
    CREATE TYPE reservation_status AS ENUM ('PENDING', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'EXPIRED');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'staff_role') THEN
    CREATE TYPE staff_role AS ENUM ('ADMIN', 'MANAGER', 'KITCHEN', 'CASHIER', 'WAITER');
  END IF;
END $$;

-- ============================================================================
-- 2. TABLES CREATION
-- ============================================================================

-- Table: restaurants
CREATE TABLE IF NOT EXISTS restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  email TEXT,
  phone TEXT,
  address TEXT,
  logo_url TEXT,
  banner_url TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  tax_percentage NUMERIC(5,2) NOT NULL DEFAULT 5.00,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_active BOOLEAN NOT NULL DEFAULT true,
  max_reservation_capacity INTEGER DEFAULT 10,
  enable_reservation_limit BOOLEAN DEFAULT true,
  daily_reset_time TIME DEFAULT '00:00:00',
  opening_time TIME DEFAULT '09:00:00',
  closing_time TIME DEFAULT '23:00:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: restaurant_tables
CREATE TABLE IF NOT EXISTS restaurant_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  table_number INTEGER NOT NULL,
  qr_token TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL DEFAULT 4,
  status table_status NOT NULL DEFAULT 'FREE',
  x_position INTEGER,
  y_position INTEGER,
  notes TEXT,
  occupied_since TIMESTAMPTZ,
  qr_access_enabled BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, table_number)
);

-- Table: staff
CREATE TABLE IF NOT EXISTS staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  auth_user_id UUID UNIQUE, -- References auth.users in Supabase
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role staff_role NOT NULL DEFAULT 'KITCHEN',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: categories
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: menu_items
CREATE TABLE IF NOT EXISTS menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  price NUMERIC(10,2) NOT NULL,
  preparation_time INTEGER NOT NULL DEFAULT 15, -- in minutes
  calories INTEGER,
  is_veg BOOLEAN NOT NULL DEFAULT false,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_available BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: sessions
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  table_id UUID NOT NULL REFERENCES restaurant_tables(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_token TEXT NOT NULL, -- local session token
  status session_status NOT NULL DEFAULT 'ACTIVE',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  table_number INTEGER,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enforce only one ACTIVE/PAYMENT_PENDING session per table
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_session_per_table 
ON sessions (table_id) 
WHERE (status IN ('ACTIVE', 'PAYMENT_PENDING'));

-- Table: orders
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
  order_number TEXT NOT NULL UNIQUE,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  tax NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  status order_status NOT NULL DEFAULT 'PLACED',
  special_notes TEXT,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  served_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: order_items
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,          -- snapshot pricing name
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL, -- snapshot pricing
  total_price NUMERIC(10,2) NOT NULL, -- quantity * unit_price
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
  payment_method payment_method NOT NULL,
  transaction_reference TEXT,
  subtotal NUMERIC(10,2) NOT NULL,
  tax NUMERIC(10,2) NOT NULL,
  discount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total NUMERIC(10,2) NOT NULL,
  status payment_status NOT NULL DEFAULT 'PENDING',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: reservations
CREATE TABLE IF NOT EXISTS reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  table_id UUID REFERENCES restaurant_tables(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  reservation_time TIMESTAMPTZ NOT NULL,
  guests INTEGER NOT NULL DEFAULT 2 CHECK (guests > 0),
  status reservation_status NOT NULL DEFAULT 'PENDING',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: audit_logs (Strictly insert-only)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: reviews (Star ratings aggregator)
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY CHECK (id >= 1 AND id <= 5),
  count INTEGER DEFAULT 0 CHECK (count >= 0)
);

-- ============================================================================
-- 3. INDEXING STRATEGY
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_tables_restaurant ON restaurant_tables(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_tables_status ON restaurant_tables(status);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_qr_access ON restaurant_tables(qr_access_enabled);
CREATE INDEX IF NOT EXISTS idx_staff_restaurant ON staff(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_staff_auth ON staff(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_menu_restaurant ON menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_menu_availability ON menu_items(is_available);
CREATE INDEX IF NOT EXISTS idx_sessions_table ON sessions(table_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_sessions_customer_token ON sessions(customer_token);
CREATE INDEX IF NOT EXISTS idx_sessions_reviewed_at ON sessions(reviewed_at) WHERE reviewed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(session_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(session_id);
CREATE INDEX IF NOT EXISTS idx_reservations_time ON reservations(reservation_time);

-- Composite Indexes
CREATE INDEX IF NOT EXISTS idx_restaurant_status ON restaurant_tables(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_restaurant_table_num ON restaurant_tables(restaurant_id, table_number);

-- ============================================================================
-- 4. BASIC FUNCTIONS & TRIGGERS
-- ============================================================================

-- Function: update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Bind updated_at triggers
DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.tables 
           WHERE table_schema = 'public' 
             AND table_name IN ('restaurants', 'restaurant_tables', 'staff', 'categories', 'menu_items', 'sessions', 'orders') 
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trigger_update_updated_at ON %I', t);
    EXECUTE format('CREATE TRIGGER trigger_update_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()', t);
  END LOOP;
END $$;

-- Function: generate qr_token if null
CREATE OR REPLACE FUNCTION set_qr_token()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.qr_token IS NULL THEN
    NEW.qr_token := encode(gen_random_bytes(16), 'hex');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_set_qr_token ON restaurant_tables;
CREATE TRIGGER trigger_set_qr_token BEFORE INSERT ON restaurant_tables 
FOR EACH ROW EXECUTE FUNCTION set_qr_token();

-- Function: generate sequential order number with row locking to prevent race conditions
CREATE OR REPLACE FUNCTION public.set_order_number()
RETURNS TRIGGER AS $$
DECLARE
  seq_num INTEGER;
  date_str TEXT;
BEGIN
  date_str := to_char(now(), 'YYYYMMDD');
  
  -- Lock orders for today to avoid duplicate sequence generation under concurrency
  SELECT COALESCE(
    MAX(CAST(SPLIT_PART(order_number, '-', 3) AS INTEGER)),
    0
  ) + 1
  INTO seq_num
  FROM orders
  WHERE placed_at::date = now()::date
  FOR UPDATE;
  
  NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_set_order_number ON orders;
CREATE TRIGGER trigger_set_order_number BEFORE INSERT ON orders 
FOR EACH ROW EXECUTE FUNCTION set_order_number();

-- Function: prevent audit_logs update/delete
CREATE OR REPLACE FUNCTION protect_audit_logs()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are read-only and cannot be updated or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_protect_audit_logs ON audit_logs;
CREATE TRIGGER trigger_protect_audit_logs BEFORE UPDATE OR DELETE ON audit_logs 
FOR EACH ROW EXECUTE FUNCTION protect_audit_logs();

-- ============================================================================
-- 5. STAFF AUTHORIZATION HELPERS
-- ============================================================================

-- Fetch staff role (no argument version)
CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS staff_role
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
$$;

-- Verify if table session is active for the token
CREATE OR REPLACE FUNCTION is_active_customer_session(session_id UUID, token TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM sessions 
    WHERE id = session_id 
      AND customer_token = token 
      AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

-- Restaurants Policies
CREATE POLICY "Public read active restaurants" ON restaurants FOR SELECT USING (is_active = true);
CREATE POLICY "Admin update restaurants" ON restaurants FOR UPDATE TO authenticated USING (current_staff_role() = 'ADMIN') WITH CHECK (current_staff_role() = 'ADMIN');

-- Tables Policies
CREATE POLICY "Public read restaurant tables" ON restaurant_tables FOR SELECT USING (true);
CREATE POLICY "Admin/Manager edit tables" ON restaurant_tables FOR ALL TO authenticated USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role])) WITH CHECK (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role]));

-- Staff Policies
CREATE POLICY "Staff read other staff" ON staff FOR SELECT TO authenticated USING (current_staff_role() IS NOT NULL);
CREATE POLICY "Admin manage staff" ON staff FOR ALL TO authenticated USING (current_staff_role() = 'ADMIN');

-- Categories Policies
CREATE POLICY "Public read active categories" ON categories FOR SELECT USING (is_active = true);
CREATE POLICY "Admin/Manager manage categories" ON categories FOR ALL TO authenticated USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role]));

-- Menu Items Policies
CREATE POLICY "Public read active menu items" ON menu_items FOR SELECT USING (is_available = true);
CREATE POLICY "Staff manage menu items" ON menu_items FOR ALL TO authenticated USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'MANAGER'::staff_role]));

-- Sessions Policies
CREATE POLICY "Customer manage own session" ON sessions FOR ALL USING (customer_token = current_setting('request.headers', true)::json->>'x-customer-token');
CREATE POLICY "Staff manage sessions" ON sessions FOR ALL TO authenticated USING (current_staff_role() IS NOT NULL);

-- Orders Policies
CREATE POLICY "Customer place and read own orders" ON orders FOR ALL USING (is_active_customer_session(session_id, current_setting('request.headers', true)::json->>'x-customer-token'));
CREATE POLICY "Staff manage orders" ON orders FOR ALL TO authenticated USING (current_staff_role() IS NOT NULL);

-- Order Items Policies
CREATE POLICY "Customer view and place order items" ON order_items FOR ALL USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND is_active_customer_session(o.session_id, current_setting('request.headers', true)::json->>'x-customer-token')));
CREATE POLICY "Staff manage order items" ON order_items FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND current_staff_role() IS NOT NULL));

-- Payments Policies
CREATE POLICY "Customer view/pay bills" ON payments FOR ALL USING (is_active_customer_session(session_id, current_setting('request.headers', true)::json->>'x-customer-token'));
CREATE POLICY "Cashier/Admin manage payments" ON payments FOR ALL TO authenticated USING (current_staff_role() = ANY (ARRAY['ADMIN'::staff_role, 'CASHIER'::staff_role, 'MANAGER'::staff_role]));

-- Reservations Policies
CREATE POLICY "Public create reservations" ON reservations FOR INSERT WITH CHECK (true);
CREATE POLICY "Staff manage reservations" ON reservations FOR ALL TO authenticated USING (current_staff_role() IS NOT NULL);

-- Audit Logs Policies
CREATE POLICY "Admin view audit logs" ON audit_logs FOR SELECT TO authenticated USING (current_staff_role() = 'ADMIN');
CREATE POLICY "System insert audit logs" ON audit_logs FOR INSERT WITH CHECK (true);

-- Reviews Policies
CREATE POLICY "Anyone can create reviews" ON reviews FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can view reviews" ON reviews FOR SELECT USING (true);

-- ============================================================================
-- 7. APPLICATION WORKFLOW RPCs (SECURITY DEFINER)
-- ============================================================================

-- RPC: Get popular dishes for admin dashboard analytics
CREATE OR REPLACE FUNCTION get_popular_dishes(lim integer DEFAULT 10)
RETURNS TABLE (
  menu_item_id uuid,
  item_name text,
  total_quantity bigint
) 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    oi.menu_item_id,
    mi.name AS item_name,
    SUM(oi.quantity) AS total_quantity
  FROM order_items oi
  INNER JOIN menu_items mi ON oi.menu_item_id = mi.id
  WHERE oi.menu_item_id IS NOT NULL
  GROUP BY oi.menu_item_id, mi.name
  ORDER BY total_quantity DESC
  LIMIT lim;
END;
$$;

-- RPC: Create (or reuse) customer session securely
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

-- RPC: Get active session ID bypass RLS for client components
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

-- RPC: Increment session total atomically (remediation for race condition)
CREATE OR REPLACE FUNCTION increment_session_total(
  p_session_id UUID,
  p_amount NUMERIC
)
RETURNS VOID AS $$
BEGIN
  UPDATE sessions 
  SET total_amount = COALESCE(total_amount, 0) + p_amount 
  WHERE id = p_session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC: Place customer order atomically (price validation, orders, items updates)
CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_customer_token text,
  p_items jsonb,
  p_notes text
)
RETURNS TABLE (
  order_id uuid,
  order_total numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session sessions%ROWTYPE;
  v_item jsonb;
  v_menu_item menu_items%ROWTYPE;
  v_qty integer;
  v_subtotal numeric := 0;
  v_tax numeric;
  v_tax_rate numeric;
  v_total numeric;
  v_order_id uuid;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'NO_ITEMS';
  END IF;

  -- Bypasses headers check
  SELECT * INTO v_session
  FROM sessions
  WHERE customer_token = p_customer_token
    AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  -- Server-side price validation
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT * INTO v_menu_item
    FROM menu_items
    WHERE id = (v_item ->> 'menu_item_id')::uuid;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'MENU_ITEM_NOT_FOUND';
    END IF;

    v_qty := (v_item ->> 'quantity')::integer;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY';
    END IF;

    v_subtotal := v_subtotal + (v_menu_item.price * v_qty);
  END LOOP;

  SELECT COALESCE(tax_percentage, 5) INTO v_tax_rate
  FROM restaurants
  WHERE id = v_session.restaurant_id;

  v_tax := round(v_subtotal * (COALESCE(v_tax_rate, 5) / 100.0), 2);
  v_total := v_subtotal + v_tax;

  INSERT INTO orders (
    restaurant_id, session_id, subtotal, tax, total, status, special_notes
  ) VALUES (
    v_session.restaurant_id, v_session.id, v_subtotal, v_tax, v_total, 'PLACED', COALESCE(p_notes, '')
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT * INTO v_menu_item FROM menu_items WHERE id = (v_item ->> 'menu_item_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    INSERT INTO order_items (
      order_id, menu_item_id, item_name, quantity, unit_price, total_price
    ) VALUES (
      v_order_id, v_menu_item.id, v_menu_item.name, v_qty, v_menu_item.price, v_menu_item.price * v_qty
    );
  END LOOP;

  UPDATE restaurant_tables
  SET status = 'OCCUPIED',
      occupied_since = COALESCE(occupied_since, now())
  WHERE id = v_session.table_id;

  -- Atomic update
  PERFORM public.increment_session_total(p_session_id => v_session.id, p_amount => v_total);

  RETURN QUERY SELECT v_order_id, v_total;
END;
$$;

-- RPC: Increment review count star rating atomically
CREATE OR REPLACE FUNCTION increment_review(star INTEGER)
RETURNS VOID AS $$
BEGIN
  IF star < 1 OR star > 5 THEN
    RAISE EXCEPTION 'Star rating must be between 1 and 5, got %', star;
  END IF;
  
  UPDATE reviews 
  SET count = count + 1 
  WHERE id = star;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Grant permissions to standard users
GRANT EXECUTE ON FUNCTION get_popular_dishes(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_session(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_session_id(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_customer_order(text, jsonb, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION increment_review(INTEGER) TO anon, authenticated;

-- ============================================================================
-- 8. INITIAL SEED DATA
-- ============================================================================

-- Create default restaurant
INSERT INTO restaurants (id, name, slug, email, phone, address, logo_url, banner_url, currency, tax_percentage, timezone, is_active)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Spice & Stone Bistro',
  'spice-and-stone',
  'contact@spiceandstone.com',
  '+919876543210',
  '12, Culinary Plaza, Food Street, Bangalore',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=100&auto=format&fit=crop&q=60',
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&auto=format&fit=crop&q=60',
  'INR',
  5.00,
  'Asia/Kolkata',
  true
) ON CONFLICT (id) DO NOTHING;

-- Seed 20 tables
INSERT INTO restaurant_tables (id, restaurant_id, table_number, qr_token, capacity, status, x_position, y_position, notes, qr_access_enabled)
VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111111', 1, 'tbl-tok-01', 2, 'FREE', 10, 10, 'Window seat', true),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111111', 2, 'tbl-tok-02', 2, 'FREE', 10, 20, 'Window seat', true),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111111', 3, 'tbl-tok-03', 4, 'FREE', 20, 10, 'Standard booth', true),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111111', 4, 'tbl-tok-04', 4, 'FREE', 20, 20, 'Standard booth', true),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111111', 5, 'tbl-tok-05', 4, 'FREE', 20, 30, 'Standard booth', true),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111111', 6, 'tbl-tok-06', 6, 'FREE', 30, 10, 'Family table', true),
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111111', 7, 'tbl-tok-07', 6, 'FREE', 30, 20, 'Family table', true),
  ('22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111111', 8, 'tbl-tok-08', 8, 'FREE', 30, 30, 'Large group table', true),
  ('22222222-2222-2222-2222-222222222209', '11111111-1111-1111-1111-111111111111', 9, 'tbl-tok-09', 2, 'FREE', 40, 10, 'Bar counter', true),
  ('22222222-2222-2222-2222-222222222210', '11111111-1111-1111-1111-111111111111', 10, 'tbl-tok-10', 2, 'FREE', 40, 20, 'Bar counter', true),
  ('22222222-2222-2222-2222-222222222211', '11111111-1111-1111-1111-111111111111', 11, 'tbl-tok-11', 2, 'FREE', 40, 30, 'Bar counter', true),
  ('22222222-2222-2222-2222-222222222212', '11111111-1111-1111-1111-111111111111', 12, 'tbl-tok-12', 4, 'FREE', 50, 10, 'Garden table', true),
  ('22222222-2222-2222-2222-222222222213', '11111111-1111-1111-1111-111111111111', 13, 'tbl-tok-13', 4, 'FREE', 50, 20, 'Garden table', true),
  ('22222222-2222-2222-2222-222222222214', '11111111-1111-1111-1111-111111111111', 14, 'tbl-tok-14', 4, 'FREE', 50, 30, 'Garden table', true),
  ('22222222-2222-2222-2222-222222222215', '11111111-1111-1111-1111-111111111111', 15, 'tbl-tok-15', 2, 'FREE', 60, 10, 'Corner cozy', true),
  ('22222222-2222-2222-2222-222222222216', '11111111-1111-1111-1111-111111111111', 16, 'tbl-tok-16', 4, 'FREE', 60, 20, 'Cozy area', true),
  ('22222222-2222-2222-2222-222222222217', '11111111-1111-1111-1111-111111111111', 17, 'tbl-tok-17', 4, 'FREE', 60, 30, 'Cozy area', true),
  ('22222222-2222-2222-2222-222222222218', '11111111-1111-1111-1111-111111111111', 18, 'tbl-tok-18', 6, 'FREE', 70, 10, 'Private dining room', true),
  ('22222222-2222-2222-2222-222222222219', '11111111-1111-1111-1111-111111111111', 19, 'tbl-tok-19', 6, 'FREE', 70, 20, 'Private dining room', true),
  ('22222222-2222-2222-2222-222222222220', '11111111-1111-1111-1111-111111111111', 20, 'tbl-tok-20', 10, 'FREE', 70, 30, 'Grand banquet table', true)
ON CONFLICT (id) DO NOTHING;

-- Seed default reviews
INSERT INTO reviews (id, count) VALUES
  (1, 0), (2, 0), (3, 0), (4, 0), (5, 0)
ON CONFLICT (id) DO NOTHING;

-- Seed staff credentials
INSERT INTO staff (id, restaurant_id, auth_user_id, full_name, email, phone, role, is_active)
VALUES
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000001', 'Rajesh Kumar', 'admin@spiceandstone.com', '+919999999901', 'ADMIN', true),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000002', 'Simran Singh', 'manager@spiceandstone.com', '+919999999902', 'MANAGER', true),
  ('33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000003', 'Chef Harpal', 'chef1@spiceandstone.com', '+919999999903', 'KITCHEN', true),
  ('33333333-3333-3333-3333-333333333304', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000004', 'Chef Maria', 'chef2@spiceandstone.com', '+919999999904', 'KITCHEN', true),
  ('33333333-3333-3333-3333-333333333305', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000005', 'Amit Sharma', 'cashier@spiceandstone.com', '+919999999905', 'CASHIER', true)
ON CONFLICT (id) DO NOTHING;

-- Seed categories
INSERT INTO categories (id, restaurant_id, name, description, image_url, display_order, is_active)
VALUES
  ('44444444-4444-4444-4444-444444444401', '11111111-1111-1111-1111-111111111111', 'Appetizers', 'Delicious finger foods to kickstart your meal', 'https://images.unsplash.com/photo-1541014741259-df529f7f7210?w=300&auto=format&fit=crop&q=60', 1, true),
  ('44444444-4444-4444-4444-444444444402', '11111111-1111-1111-1111-111111111111', 'Soups & Salads', 'Fresh and healthy greens and broths', 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&auto=format&fit=crop&q=60', 2, true),
  ('44444444-4444-4444-4444-444444444403', '11111111-1111-1111-1111-111111111111', 'Main Course (Veg)', 'Rich, traditional vegetarian courses', 'https://images.unsplash.com/photo-1585938338392-50a59970d8ee?w=300&auto=format&fit=crop&q=60', 3, true),
  ('44444444-4444-4444-4444-444444444404', '11111111-1111-1111-1111-111111111111', 'Main Course (Non-Veg)', 'Sumptuous meat and poultry selections', 'https://images.unsplash.com/photo-1603360946369-dc9bb6258143?w=300&auto=format&fit=crop&q=60', 4, true),
  ('44444444-4444-4444-4444-444444444405', '11111111-1111-1111-1111-111111111111', 'Breads & Rice', 'Fragrant basmati and clay-oven tandoor breads', 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?w=300&auto=format&fit=crop&q=60', 5, true),
  ('44444444-4444-4444-4444-444444444406', '11111111-1111-1111-1111-111111111111', 'Desserts', 'Sweet treats and frozen delicacies', 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&auto=format&fit=crop&q=60', 6, true),
  ('44444444-4444-4444-4444-444444444407', '11111111-1111-1111-1111-111111111111', 'Mocktails', 'Freshly blended non-alcoholic mixed drinks', 'https://images.unsplash.com/photo-1536935338788-846bb9981813?w=300&auto=format&fit=crop&q=60', 7, true),
  ('44444444-4444-4444-4444-444444444408', '11111111-1111-1111-1111-111111111111', 'Beverages', 'Chilled sodas, mineral waters and warm teas', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=300&auto=format&fit=crop&q=60', 8, true)
ON CONFLICT (id) DO NOTHING;

-- Seed menu items
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order)
VALUES
  -- Appetizers
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Paneer Tikka Sufiyana', 'Clay oven grilled cottage cheese cubes in fennel marinade', 290.00, 15, 320, true, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Hara Bhara Kebab', 'Spinach and green pea patties filled with cottage cheese', 240.00, 12, 210, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Dahi Ke Sholay', 'Bread rolls stuffed with spiced hung curd and bell peppers', 260.00, 15, 290, true, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Tandoori Chicken Lal', 'Half chicken marinated in yogurt and traditional spices', 380.00, 20, 410, false, true, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Murgh Malai Tikka', 'Boneless chicken cubes grilled with cheese and cream marinade', 340.00, 18, 380, false, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Amritsari Fish Fry', 'Gram-flour battered fish fingers with carom seed flavor', 390.00, 12, 340, false, false, true, 6),
  -- Soups & Salads
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Tomato Basil Shorba', 'Rich Indian tomato broth garnished with fresh coriander', 160.00, 10, 95, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Manchow Soup Veg', 'Spicy Chinese ginger soup topped with crispy noodles', 170.00, 10, 120, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Manchow Soup Chicken', 'Spicy Chinese shredded chicken broth with egg drop', 190.00, 10, 180, false, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Classic Caesar Salad Veg', 'Romaine lettuce, garlic croutons and shaved parmesan cheese', 210.00, 8, 220, true, false, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Grilled Chicken Caesar Salad', 'Classic Caesar salad topped with tandoori grilled chicken breasts', 270.00, 12, 310, false, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Kachumber Salad', 'Diced cucumber, tomatoes, onions tossed with lemon juice and salt', 120.00, 5, 45, true, false, true, 6),
  -- Main Course Veg
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Paneer Butter Masala', 'Cottage cheese cubes simmered in creamy tomato-cashew gravy', 320.00, 15, 480, true, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Kadhai Paneer', 'Paneer tossed with capsicum and fresh ground kadhai spices', 320.00, 15, 440, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Dal Makhani Shahi', 'Slow-cooked black lentils overnight with butter and fresh cream', 280.00, 20, 510, true, true, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Yellow Dal Double Tadka', 'Yellow lentils tempered twice with cumin, garlic and dry red chilies', 220.00, 10, 290, true, false, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Pindi Chole', 'Spicy chickpeas cooked dry in rich brown spices and raw mango powder', 240.00, 12, 310, true, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Subz Miloni Diwani', 'Seasonal garden vegetables cooked in smooth spinach and cashew gravy', 270.00, 15, 260, true, false, true, 6),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Aloo Gobhi Adraki', 'Dry potatoes and cauliflower florets with plenty of julienned ginger', 230.00, 12, 190, true, false, true, 7),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Malai Kofta Sweet', 'Paneer dumplings stuffed with dry fruits, served in creamy white gravy', 340.00, 18, 540, true, false, true, 8),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Methi Matar Malai', 'Green peas cooked with fresh fenugreek leaves in sweet cream gravy', 290.00, 15, 390, true, false, true, 9),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Mix Veg Kolhapuri', 'Assorted vegetables cooked in extremely spicy red coconut gravy', 260.00, 15, 280, true, false, true, 10),
  -- Main Course Non-Veg
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Butter Chicken Classic', 'Tandoori chicken pulled off-bone, simmered in sweet butter tomato gravy', 390.00, 15, 590, false, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Kadhai Murgh', 'Boneless chicken cubes tossed with capsicum and fresh coriander seeds', 370.00, 15, 490, false, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Chicken Rara', 'Boneless chicken simmered with chicken minced meat in thick brown gravy', 420.00, 18, 540, false, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Lal Maas Rajasthani', 'Extremely spicy lamb mutton cooked with Mathania dried red chilies', 490.00, 22, 620, false, true, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Mutton Rogan Josh', 'Classic Kashmiri lamb mutton slow cooked in saffron yogurt gravy', 480.00, 20, 580, false, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Mutton Bhuna Gosht', 'Dry roasted mutton pieces cooked in fried onions and ginger-garlic', 490.00, 22, 590, false, false, true, 6),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Goan Fish Curry', 'Fillet of fish simmered in tangy yellow coconut and tamarind curry', 440.00, 15, 390, false, false, true, 7),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Prawn Masala Malabari', 'Fresh sea prawns cooked with coconut milk, curry leaves and green chilies', 470.00, 15, 360, false, false, true, 8),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Egg Curry Masala', 'Boiled fried eggs simmered in onion-tomato home style gravy', 240.00, 10, 280, false, false, true, 9),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Bhuna Murgh Masala', 'Pan roasted chicken with whole dry red spices and brown onions', 360.00, 15, 460, false, false, true, 10),
  -- Breads & Rice
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Tandoori Roti Plain', 'Whole wheat flatbread baked in hot clay oven', 40.00, 5, 110, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Butter Naan Classic', 'Refined flour leavened bread coated with white butter', 65.00, 5, 230, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Garlic Butter Naan', 'Clay-oven baked bread flavored with minced garlic and butter', 80.00, 5, 245, true, true, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Lachha Paratha Butter', 'Multi-layered crispy whole wheat flour flatbread with butter', 75.00, 6, 260, true, false, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Basmati Steamed Rice', 'Plain boiled premium long grain fragrant basmati rice', 130.00, 8, 205, true, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Jeera Pea Pulao', 'Basmati rice tossed with roasted cumin seeds and sweet green peas', 170.00, 10, 240, true, false, true, 6),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Subz Dum Biryani', 'Slow cooked rice and vegetables layered with mint and saffron', 290.00, 15, 490, true, true, true, 7),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Awadhi Chicken Biryani', 'Classic dum cooked basmati rice with marinated spiced bone chicken', 390.00, 18, 610, false, true, true, 8),
  -- Desserts
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Gulab Jamun Kesar', 'Deep-fried condensed milk dumplings soaked in saffron sugar syrup', 110.00, 5, 290, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Angoori Rasmalai', 'Soft mini cottage cheese balls soaked in sweet cardamon rich milk', 140.00, 5, 240, true, true, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Moong Dal Halwa', 'Rich traditional roasted yellow lentil pudding with clarified butter', 150.00, 8, 380, true, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Kulfi Falooda Malai', 'Creamy home style frozen milk stick with vermicelli and rose syrup', 160.00, 5, 310, true, false, true, 4),
  -- Mocktails
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444407', 'Mint Mojito Virgin', 'Refreshing muddled mint leaves, lime wedges, sugar syrup and club soda', 140.00, 5, 90, true, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444407', 'Mango Basil Smash', 'Sweet mango pulp shaken with fresh basil leaves, lemon and tonic water', 160.00, 5, 130, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444407', 'Cranberry Sangria Mocktail', 'Rich cranberry juice, chopped fresh apples and oranges, orange bitters', 180.00, 5, 115, true, false, true, 3),
  -- Beverages
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444408', 'Masala Chai Kettle', 'Traditional Indian milk tea brewed with cardamom, ginger and cloves', 90.00, 8, 75, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444408', 'Fresh Lime Soda Sweet-Salt', 'Fresh squeezed lime juice with club soda, sugar and black rock salt', 90.00, 4, 85, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444408', 'Himalayan Spring Water', 'Chilled packaged premium natural spring mineral water (1 Liter)', 60.00, 1, 0, true, false, true, 3)
ON CONFLICT (id) DO NOTHING;

-- Seed reservations
INSERT INTO reservations (id, restaurant_id, table_id, customer_name, phone, reservation_time, guests, status, notes)
VALUES
  ('77777777-7777-7777-7777-777777777701', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'Arjun Kapoor', '+919998887771', now() + interval '2 hours', 2, 'CONFIRMED', 'Window preference'),
  ('77777777-7777-7777-7777-777777777702', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222206', 'Priya Menon', '+919998887772', now() + interval '5 hours', 6, 'PENDING', 'Birthday celebration'),
  ('77777777-7777-7777-7777-777777777703', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222208', 'Vikram Rathore', '+919998887773', now() - interval '1 day', 8, 'COMPLETED', 'Corporate meeting')
ON CONFLICT (id) DO NOTHING;

-- Add sample analytics / dashboard historical values
INSERT INTO sessions (id, restaurant_id, table_id, customer_name, customer_token, status, started_at, completed_at, total_amount, table_number)
VALUES
  ('55555555-5555-5555-5555-555555555502', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222205', 'Kiran Sen', 'cust-tok-kiran', 'COMPLETED', now() - interval '25 hours', now() - interval '24 hours', 1627.50, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO orders (id, restaurant_id, session_id, order_number, subtotal, tax, total, status, placed_at, accepted_at, served_at)
VALUES
  ('66666666-6666-6666-6666-666666666602', '11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555502', 'ORD-SEED-002', 1550.00, 77.50, 1627.50, 'SERVED', now() - interval '24 hours 50 minutes', now() - interval '24 hours 45 minutes', now() - interval '24 hours 20 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO order_items (id, order_id, menu_item_id, item_name, quantity, unit_price, total_price, notes)
VALUES
  ('88888888-8888-8888-8888-888888888801', '66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Butter Chicken Classic' LIMIT 1), 'Butter Chicken Classic', 2, 390.00, 780.00, NULL),
  ('88888888-8888-8888-8888-888888888802', '66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Garlic Butter Naan' LIMIT 1), 'Garlic Butter Naan', 4, 80.00, 320.00, NULL),
  ('88888888-8888-8888-8888-888888888803', '66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Amritsari Fish Fry' LIMIT 1), 'Amritsari Fish Fry', 1, 390.00, 390.00, NULL),
  ('88888888-8888-8888-8888-888888888804', '66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Himalayan Spring Water' LIMIT 1), 'Himalayan Spring Water', 1, 60.00, 60.00, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO payments (id, restaurant_id, session_id, payment_method, transaction_reference, subtotal, tax, discount, total, status, paid_at)
VALUES (
  '99999999-9999-9999-9999-999999999901',
  '11111111-1111-1111-1111-111111111111',
  '55555555-5555-5555-5555-555555555502',
  'UPI',
  'TXN-9876543210',
  1550.00,
  77.50,
  0.00,
  1627.50,
  'SUCCESS',
  now() - interval '24 hours'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO audit_logs (id, restaurant_id, action, entity, entity_id, metadata)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'CREATE_TABLE', 'restaurant_tables', '22222222-2222-2222-2222-222222222201', '{"table_number": 1, "capacity": 2}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'ACCEPT_ORDER', 'orders', '66666666-6666-6666-6666-666666666601', '{"order_number": "ORD-SEED-001"}')
ON CONFLICT (id) DO NOTHING;
