-- Idempotent PostgreSQL Migration Script
-- Target: Supabase / PostgreSQL 15+
-- Restaurant Management System Schema v2.0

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
    CREATE TYPE staff_role AS ENUM ('ADMIN', 'MANAGER', 'KITCHEN', 'CASHIER');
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

-- ============================================================================
-- 3. TRIGGERS, INDEXES AND PROCEDURES
-- ============================================================================

-- Indexing Strategy
CREATE INDEX IF NOT EXISTS idx_tables_restaurant ON restaurant_tables(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_tables_status ON restaurant_tables(status);
CREATE INDEX IF NOT EXISTS idx_staff_restaurant ON staff(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_staff_auth ON staff(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_menu_restaurant ON menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_menu_availability ON menu_items(is_available);
CREATE INDEX IF NOT EXISTS idx_sessions_table ON sessions(table_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(session_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(session_id);
CREATE INDEX IF NOT EXISTS idx_reservations_time ON reservations(reservation_time);

-- Composite Indexes
CREATE INDEX IF NOT EXISTS idx_restaurant_status ON restaurant_tables(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_restaurant_table_num ON restaurant_tables(restaurant_id, table_number);

-- Trigger Function: update updated_at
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

-- Trigger Function: generate qr_token if null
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

-- Trigger Function: generate sequential order number
CREATE OR REPLACE FUNCTION set_order_number()
RETURNS TRIGGER AS $$
DECLARE
  seq_num INTEGER;
  date_str TEXT;
BEGIN
  date_str := to_char(now(), 'YYYYMMDD');
  
  SELECT COALESCE(COUNT(*), 0) + 1 INTO seq_num
  FROM orders
  WHERE placed_at::date = now()::date
    AND restaurant_id = NEW.restaurant_id;
  
  NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_set_order_number ON orders;
CREATE TRIGGER trigger_set_order_number BEFORE INSERT ON orders 
FOR EACH ROW EXECUTE FUNCTION set_order_number();

-- Trigger Function: prevent audit_logs update/delete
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
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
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

-- Helper Function: Check Staff Role from token UID
CREATE OR REPLACE FUNCTION current_staff_role(rest_id UUID)
RETURNS staff_role AS $$
DECLARE
  role_val staff_role;
BEGIN
  SELECT role INTO role_val
  FROM staff
  WHERE auth_user_id = auth.uid()
    AND restaurant_id = rest_id
    AND is_active = true;
  RETURN role_val;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper Function: Check if table token matches active session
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

-- --- Restaurants Policies ---
CREATE POLICY "Public read active restaurants" ON restaurants
  FOR SELECT USING (is_active = true);

CREATE POLICY "Admin write restaurants" ON restaurants
  FOR ALL USING (current_staff_role(id) = 'ADMIN');

-- --- Tables Policies ---
CREATE POLICY "Public read restaurant tables" ON restaurant_tables
  FOR SELECT USING (true);

CREATE POLICY "Admin/Manager edit tables" ON restaurant_tables
  FOR ALL USING (current_staff_role(restaurant_id) IN ('ADMIN', 'MANAGER'));

-- --- Staff Policies ---
CREATE POLICY "Staff read other staff" ON staff
  FOR SELECT USING (current_staff_role(restaurant_id) IS NOT NULL);

CREATE POLICY "Admin manage staff" ON staff
  FOR ALL USING (current_staff_role(restaurant_id) = 'ADMIN');

-- --- Categories Policies ---
CREATE POLICY "Public read active categories" ON categories
  FOR SELECT USING (is_active = true);

CREATE POLICY "Admin/Manager manage categories" ON categories
  FOR ALL USING (current_staff_role(restaurant_id) IN ('ADMIN', 'MANAGER'));

-- --- Menu Items Policies ---
CREATE POLICY "Public read active menu items" ON menu_items
  FOR SELECT USING (is_available = true);

CREATE POLICY "Staff manage menu items" ON menu_items
  FOR ALL USING (current_staff_role(restaurant_id) IN ('ADMIN', 'MANAGER'));

-- --- Sessions Policies ---
CREATE POLICY "Customer manage own session" ON sessions
  FOR ALL USING (
    customer_token = current_setting('request.headers', true)::json->>'x-customer-token'
  );

CREATE POLICY "Staff manage sessions" ON sessions
  FOR ALL USING (current_staff_role(restaurant_id) IS NOT NULL);

-- --- Orders Policies ---
CREATE POLICY "Customer place and read own orders" ON orders
  FOR ALL USING (
    is_active_customer_session(session_id, current_setting('request.headers', true)::json->>'x-customer-token')
  );

CREATE POLICY "Staff manage orders" ON orders
  FOR ALL USING (current_staff_role(restaurant_id) IS NOT NULL);

-- --- Order Items Policies ---
CREATE POLICY "Customer view and place order items" ON order_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id
        AND is_active_customer_session(o.session_id, current_setting('request.headers', true)::json->>'x-customer-token')
    )
  );

CREATE POLICY "Staff manage order items" ON order_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id
        AND current_staff_role(o.restaurant_id) IS NOT NULL
    )
  );

-- --- Payments Policies ---
CREATE POLICY "Customer view/pay bills" ON payments
  FOR ALL USING (
    is_active_customer_session(session_id, current_setting('request.headers', true)::json->>'x-customer-token')
  );

CREATE POLICY "Cashier/Admin manage payments" ON payments
  FOR ALL USING (current_staff_role(restaurant_id) IN ('ADMIN', 'CASHIER', 'MANAGER'));

-- --- Reservations Policies ---
CREATE POLICY "Public create reservations" ON reservations
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Staff manage reservations" ON reservations
  FOR ALL USING (current_staff_role(restaurant_id) IS NOT NULL);

-- --- Audit Logs Policies ---
CREATE POLICY "Admin view audit logs" ON audit_logs
  FOR SELECT USING (current_staff_role(restaurant_id) = 'ADMIN');

CREATE POLICY "System insert audit logs" ON audit_logs
  FOR INSERT WITH CHECK (true);
