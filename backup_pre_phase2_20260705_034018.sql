


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."order_status" AS ENUM (
    'PLACED',
    'ACCEPTED',
    'PREPARING',
    'READY',
    'SERVED',
    'CANCELLED'
);


ALTER TYPE "public"."order_status" OWNER TO "postgres";


CREATE TYPE "public"."payment_method" AS ENUM (
    'CASH',
    'UPI',
    'CARD'
);


ALTER TYPE "public"."payment_method" OWNER TO "postgres";


CREATE TYPE "public"."payment_status" AS ENUM (
    'PENDING',
    'SUCCESS',
    'FAILED',
    'REFUNDED'
);


ALTER TYPE "public"."payment_status" OWNER TO "postgres";


CREATE TYPE "public"."reservation_status" AS ENUM (
    'PENDING',
    'CONFIRMED',
    'SEATED',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
);


ALTER TYPE "public"."reservation_status" OWNER TO "postgres";


CREATE TYPE "public"."session_status" AS ENUM (
    'ACTIVE',
    'PAYMENT_PENDING',
    'COMPLETED',
    'ARCHIVED'
);


ALTER TYPE "public"."session_status" OWNER TO "postgres";


CREATE TYPE "public"."staff_role" AS ENUM (
    'ADMIN',
    'MANAGER',
    'KITCHEN',
    'CASHIER',
    'WAITER'
);


ALTER TYPE "public"."staff_role" OWNER TO "postgres";


CREATE TYPE "public"."table_status" AS ENUM (
    'FREE',
    'OCCUPIED',
    'RESERVED',
    'MAINTENANCE'
);


ALTER TYPE "public"."table_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_staff_role"() RETURNS "public"."staff_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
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


ALTER FUNCTION "public"."current_staff_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_staff_role"("rest_id" "uuid") RETURNS "public"."staff_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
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
$$;


ALTER FUNCTION "public"."current_staff_role"("rest_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_review"("star" integer) RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  UPDATE public.reviews
  SET    count = count + 1
  WHERE  id = star;
$$;


ALTER FUNCTION "public"."increment_review"("star" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_active_customer_session"("session_id" "uuid", "token" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM sessions 
    WHERE id = session_id 
      AND customer_token = token 
      AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  );
END;
$$;


ALTER FUNCTION "public"."is_active_customer_session"("session_id" "uuid", "token" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_table_free_without_payment"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  active_session_id UUID;
  payment_exists BOOLEAN;
BEGIN
  IF NEW.status = 'FREE' AND OLD.status != 'FREE' THEN
    SELECT id INTO active_session_id
    FROM public.sessions
    WHERE table_id = NEW.id
      AND status IN ('ACTIVE', 'PAYMENT_PENDING')
    LIMIT 1;
    
    IF active_session_id IS NOT NULL THEN
      SELECT EXISTS(
        SELECT 1 FROM public.payments
        WHERE session_id = active_session_id
          AND status = 'SUCCESS'
      ) INTO payment_exists;
      
      IF NOT payment_exists THEN
        RAISE EXCEPTION 'Cannot free table: active session % has no completed payment. Process payment first.', active_session_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."prevent_table_free_without_payment"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."protect_audit_logs"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are read-only and cannot be updated or deleted.';
END;
$$;


ALTER FUNCTION "public"."protect_audit_logs"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_order_number"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
  seq_num INTEGER;
  date_str TEXT;
BEGIN
  date_str := to_char(now(), 'YYYYMMDD');
  
  SELECT COALESCE(COUNT(*), 0) + 1 INTO seq_num
  FROM orders
  WHERE restaurant_id = NEW.restaurant_id
    AND placed_at::date = now()::date;
  
  NEW.order_number := 'ORD-' || date_str || '-' || lpad(seq_num::text, 4, '0');
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_order_number"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_qr_token"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.qr_token IS NULL THEN
    NEW.qr_token := encode(gen_random_bytes(16), 'hex');
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_qr_token"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "staff_id" "uuid",
    "action" "text" NOT NULL,
    "entity" "text" NOT NULL,
    "entity_id" "uuid" NOT NULL,
    "metadata" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "image_url" "text",
    "display_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."menu_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "category_id" "uuid",
    "name" "text" NOT NULL,
    "description" "text",
    "image_url" "text",
    "price" numeric(10,2) NOT NULL,
    "preparation_time" integer DEFAULT 15 NOT NULL,
    "calories" integer,
    "is_veg" boolean DEFAULT false NOT NULL,
    "is_featured" boolean DEFAULT false NOT NULL,
    "is_available" boolean DEFAULT true NOT NULL,
    "display_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."menu_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "menu_item_id" "uuid",
    "item_name" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "unit_price" numeric(10,2) NOT NULL,
    "total_price" numeric(10,2) NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "order_items_quantity_check" CHECK (("quantity" > 0))
);


ALTER TABLE "public"."order_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "order_number" "text" NOT NULL,
    "subtotal" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "tax" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "total" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "status" "public"."order_status" DEFAULT 'PLACED'::"public"."order_status" NOT NULL,
    "special_notes" "text",
    "placed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "accepted_at" timestamp with time zone,
    "served_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "payment_method" "public"."payment_method" NOT NULL,
    "transaction_reference" "text",
    "subtotal" numeric(10,2) NOT NULL,
    "tax" numeric(10,2) NOT NULL,
    "discount" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "total" numeric(10,2) NOT NULL,
    "status" "public"."payment_status" DEFAULT 'PENDING'::"public"."payment_status" NOT NULL,
    "paid_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."payments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."reservations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "table_id" "uuid",
    "customer_name" "text" NOT NULL,
    "phone" "text" NOT NULL,
    "reservation_time" timestamp with time zone NOT NULL,
    "guests" integer DEFAULT 2 NOT NULL,
    "status" "public"."reservation_status" DEFAULT 'PENDING'::"public"."reservation_status" NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL,
    CONSTRAINT "reservations_guests_check" CHECK (("guests" > 0))
);


ALTER TABLE "public"."reservations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."restaurant_tables" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "table_number" integer NOT NULL,
    "qr_token" "text" NOT NULL,
    "capacity" integer DEFAULT 4 NOT NULL,
    "status" "public"."table_status" DEFAULT 'FREE'::"public"."table_status" NOT NULL,
    "x_position" integer,
    "y_position" integer,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "occupied_since" timestamp with time zone,
    "qr_access_enabled" boolean DEFAULT true NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."restaurant_tables" OWNER TO "postgres";


COMMENT ON COLUMN "public"."restaurant_tables"."qr_access_enabled" IS 'Controls whether the QR code/URL allows access to the menu page. When disabled, shows an error page instead.';



CREATE TABLE IF NOT EXISTS "public"."restaurants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "address" "text",
    "logo_url" "text",
    "banner_url" "text",
    "currency" "text" DEFAULT 'INR'::"text" NOT NULL,
    "tax_percentage" numeric(5,2) DEFAULT 5.00 NOT NULL,
    "timezone" "text" DEFAULT 'Asia/Kolkata'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "max_reservation_capacity" integer DEFAULT 10,
    "enable_reservation_limit" boolean DEFAULT true,
    "daily_reset_time" time without time zone DEFAULT '00:00:00'::time without time zone NOT NULL,
    "opening_time" time without time zone DEFAULT '09:00:00'::time without time zone,
    "closing_time" time without time zone DEFAULT '23:00:00'::time without time zone
);


ALTER TABLE "public"."restaurants" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."reviews" (
    "id" integer NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "reviews_count_check" CHECK (("count" >= 0)),
    CONSTRAINT "reviews_id_check" CHECK ((("id" >= 1) AND ("id" <= 5)))
);


ALTER TABLE "public"."reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "table_id" "uuid",
    "customer_name" "text" NOT NULL,
    "customer_token" "text" NOT NULL,
    "status" "public"."session_status" DEFAULT 'ACTIVE'::"public"."session_status" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone,
    "total_amount" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "table_number" integer,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."sessions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."staff" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "auth_user_id" "uuid",
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "phone" "text",
    "role" "public"."staff_role" DEFAULT 'KITCHEN'::"public"."staff_role" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "last_login" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "restaurant_id" "uuid" NOT NULL
);


ALTER TABLE "public"."staff" OWNER TO "postgres";


ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."menu_items"
    ADD CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."restaurant_tables"
    ADD CONSTRAINT "restaurant_tables_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."restaurant_tables"
    ADD CONSTRAINT "restaurant_tables_qr_token_key" UNIQUE ("qr_token");



ALTER TABLE ONLY "public"."restaurant_tables"
    ADD CONSTRAINT "restaurant_tables_restaurant_id_table_number_key" UNIQUE ("restaurant_id", "table_number");



ALTER TABLE ONLY "public"."restaurants"
    ADD CONSTRAINT "restaurants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."restaurants"
    ADD CONSTRAINT "restaurants_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sessions"
    ADD CONSTRAINT "sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."staff"
    ADD CONSTRAINT "staff_auth_user_id_key" UNIQUE ("auth_user_id");



ALTER TABLE ONLY "public"."staff"
    ADD CONSTRAINT "staff_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."staff"
    ADD CONSTRAINT "staff_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_menu_availability" ON "public"."menu_items" USING "btree" ("is_available");



CREATE INDEX "idx_menu_category" ON "public"."menu_items" USING "btree" ("category_id");



CREATE INDEX "idx_order_items_order" ON "public"."order_items" USING "btree" ("order_id");



CREATE INDEX "idx_orders_session" ON "public"."orders" USING "btree" ("session_id");



CREATE INDEX "idx_orders_status" ON "public"."orders" USING "btree" ("status");



CREATE INDEX "idx_payments_session" ON "public"."payments" USING "btree" ("session_id");



CREATE INDEX "idx_reservations_time" ON "public"."reservations" USING "btree" ("reservation_time");



CREATE INDEX "idx_restaurant_tables_qr_access" ON "public"."restaurant_tables" USING "btree" ("qr_access_enabled");



CREATE INDEX "idx_sessions_status" ON "public"."sessions" USING "btree" ("status");



CREATE INDEX "idx_sessions_table" ON "public"."sessions" USING "btree" ("table_id");



CREATE INDEX "idx_staff_auth" ON "public"."staff" USING "btree" ("auth_user_id");



CREATE INDEX "idx_tables_status" ON "public"."restaurant_tables" USING "btree" ("status");



CREATE UNIQUE INDEX "unique_active_session_per_table" ON "public"."sessions" USING "btree" ("table_id") WHERE ("status" = ANY (ARRAY['ACTIVE'::"public"."session_status", 'PAYMENT_PENDING'::"public"."session_status"]));



CREATE OR REPLACE TRIGGER "trigger_prevent_free_without_payment" BEFORE UPDATE ON "public"."restaurant_tables" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_table_free_without_payment"();



CREATE OR REPLACE TRIGGER "trigger_protect_audit_logs" BEFORE DELETE OR UPDATE ON "public"."audit_logs" FOR EACH ROW EXECUTE FUNCTION "public"."protect_audit_logs"();



CREATE OR REPLACE TRIGGER "trigger_set_order_number" BEFORE INSERT ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."set_order_number"();



CREATE OR REPLACE TRIGGER "trigger_set_qr_token" BEFORE INSERT ON "public"."restaurant_tables" FOR EACH ROW EXECUTE FUNCTION "public"."set_qr_token"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."categories" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."menu_items" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."restaurant_tables" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."restaurants" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."sessions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_update_updated_at" BEFORE UPDATE ON "public"."staff" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."menu_items"
    ADD CONSTRAINT "menu_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."menu_items"
    ADD CONSTRAINT "menu_items_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "public"."restaurant_tables"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."restaurant_tables"
    ADD CONSTRAINT "restaurant_tables_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."sessions"
    ADD CONSTRAINT "sessions_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."sessions"
    ADD CONSTRAINT "sessions_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "public"."restaurant_tables"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."staff"
    ADD CONSTRAINT "staff_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE RESTRICT;



CREATE POLICY "Admin manage staff" ON "public"."staff" USING (("public"."current_staff_role"("restaurant_id") = 'ADMIN'::"public"."staff_role"));



CREATE POLICY "Admin view audit logs" ON "public"."audit_logs" FOR SELECT USING (("public"."current_staff_role"("restaurant_id") = 'ADMIN'::"public"."staff_role"));



CREATE POLICY "Admin write restaurants" ON "public"."restaurants" USING (("public"."current_staff_role"("id") = 'ADMIN'::"public"."staff_role"));



CREATE POLICY "Admin/Manager edit tables" ON "public"."restaurant_tables" TO "authenticated" USING (("public"."current_staff_role"() = ANY (ARRAY['ADMIN'::"public"."staff_role", 'MANAGER'::"public"."staff_role"]))) WITH CHECK (("public"."current_staff_role"() = ANY (ARRAY['ADMIN'::"public"."staff_role", 'MANAGER'::"public"."staff_role"])));



CREATE POLICY "Admin/Manager manage categories" ON "public"."categories" USING (("public"."current_staff_role"("restaurant_id") = ANY (ARRAY['ADMIN'::"public"."staff_role", 'MANAGER'::"public"."staff_role"])));



CREATE POLICY "Cashier/Admin manage payments" ON "public"."payments" USING (("public"."current_staff_role"("restaurant_id") = ANY (ARRAY['ADMIN'::"public"."staff_role", 'CASHIER'::"public"."staff_role", 'MANAGER'::"public"."staff_role"])));



CREATE POLICY "Customer manage own session" ON "public"."sessions" USING (("customer_token" = (("current_setting"('request.headers'::"text", true))::json ->> 'x-customer-token'::"text")));



CREATE POLICY "Customer place and read own orders" ON "public"."orders" USING ("public"."is_active_customer_session"("session_id", (("current_setting"('request.headers'::"text", true))::json ->> 'x-customer-token'::"text")));



CREATE POLICY "Customer view and place order items" ON "public"."order_items" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE (("o"."id" = "order_items"."order_id") AND "public"."is_active_customer_session"("o"."session_id", (("current_setting"('request.headers'::"text", true))::json ->> 'x-customer-token'::"text"))))));



CREATE POLICY "Customer view/pay bills" ON "public"."payments" USING ("public"."is_active_customer_session"("session_id", (("current_setting"('request.headers'::"text", true))::json ->> 'x-customer-token'::"text")));



CREATE POLICY "Public create reservations" ON "public"."reservations" FOR INSERT WITH CHECK (true);



CREATE POLICY "Public read active categories" ON "public"."categories" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public read active menu items" ON "public"."menu_items" FOR SELECT USING (("is_available" = true));



CREATE POLICY "Public read active restaurants" ON "public"."restaurants" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public read restaurant tables" ON "public"."restaurant_tables" FOR SELECT USING (true);



CREATE POLICY "Staff manage menu items" ON "public"."menu_items" USING (("public"."current_staff_role"("restaurant_id") = ANY (ARRAY['ADMIN'::"public"."staff_role", 'MANAGER'::"public"."staff_role"])));



CREATE POLICY "Staff manage order items" ON "public"."order_items" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE (("o"."id" = "order_items"."order_id") AND ("public"."current_staff_role"("o"."restaurant_id") IS NOT NULL)))));



CREATE POLICY "Staff manage orders" ON "public"."orders" USING (("public"."current_staff_role"("restaurant_id") IS NOT NULL));



CREATE POLICY "Staff manage reservations" ON "public"."reservations" USING (("public"."current_staff_role"("restaurant_id") IS NOT NULL));



CREATE POLICY "Staff manage sessions" ON "public"."sessions" USING (("public"."current_staff_role"("restaurant_id") IS NOT NULL));



CREATE POLICY "Staff read other staff" ON "public"."staff" FOR SELECT USING (("public"."current_staff_role"("restaurant_id") IS NOT NULL));



CREATE POLICY "System insert audit logs" ON "public"."audit_logs" FOR INSERT WITH CHECK (true);



ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."menu_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."order_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."payments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reservations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."restaurant_tables" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."restaurants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reviews" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "reviews_read_public" ON "public"."reviews" FOR SELECT USING (true);



CREATE POLICY "reviews_update_service_only" ON "public"."reviews" FOR UPDATE USING (("auth"."role"() = 'service_role'::"text"));



ALTER TABLE "public"."sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."staff" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."order_items";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."orders";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."restaurant_tables";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."sessions";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































GRANT ALL ON FUNCTION "public"."current_staff_role"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_staff_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_staff_role"() TO "service_role";



GRANT ALL ON FUNCTION "public"."current_staff_role"("rest_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."current_staff_role"("rest_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_staff_role"("rest_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_review"("star" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."increment_review"("star" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_review"("star" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."is_active_customer_session"("session_id" "uuid", "token" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."is_active_customer_session"("session_id" "uuid", "token" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_active_customer_session"("session_id" "uuid", "token" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."prevent_table_free_without_payment"() TO "anon";
GRANT ALL ON FUNCTION "public"."prevent_table_free_without_payment"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."prevent_table_free_without_payment"() TO "service_role";



GRANT ALL ON FUNCTION "public"."protect_audit_logs"() TO "anon";
GRANT ALL ON FUNCTION "public"."protect_audit_logs"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."protect_audit_logs"() TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_order_number"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_qr_token"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_qr_token"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_qr_token"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";


















GRANT ALL ON TABLE "public"."audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."categories" TO "anon";
GRANT ALL ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT ALL ON TABLE "public"."menu_items" TO "anon";
GRANT ALL ON TABLE "public"."menu_items" TO "authenticated";
GRANT ALL ON TABLE "public"."menu_items" TO "service_role";



GRANT ALL ON TABLE "public"."order_items" TO "anon";
GRANT ALL ON TABLE "public"."order_items" TO "authenticated";
GRANT ALL ON TABLE "public"."order_items" TO "service_role";



GRANT ALL ON TABLE "public"."orders" TO "anon";
GRANT ALL ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT ALL ON TABLE "public"."payments" TO "anon";
GRANT ALL ON TABLE "public"."payments" TO "authenticated";
GRANT ALL ON TABLE "public"."payments" TO "service_role";



GRANT ALL ON TABLE "public"."reservations" TO "anon";
GRANT ALL ON TABLE "public"."reservations" TO "authenticated";
GRANT ALL ON TABLE "public"."reservations" TO "service_role";



GRANT ALL ON TABLE "public"."restaurant_tables" TO "anon";
GRANT ALL ON TABLE "public"."restaurant_tables" TO "authenticated";
GRANT ALL ON TABLE "public"."restaurant_tables" TO "service_role";



GRANT ALL ON TABLE "public"."restaurants" TO "anon";
GRANT ALL ON TABLE "public"."restaurants" TO "authenticated";
GRANT ALL ON TABLE "public"."restaurants" TO "service_role";



GRANT ALL ON TABLE "public"."reviews" TO "anon";
GRANT ALL ON TABLE "public"."reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."reviews" TO "service_role";



GRANT ALL ON TABLE "public"."sessions" TO "anon";
GRANT ALL ON TABLE "public"."sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."sessions" TO "service_role";



GRANT ALL ON TABLE "public"."staff" TO "anon";
GRANT ALL ON TABLE "public"."staff" TO "authenticated";
GRANT ALL ON TABLE "public"."staff" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";



































