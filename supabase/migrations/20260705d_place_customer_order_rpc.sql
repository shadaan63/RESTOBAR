-- Migration: Add SECURITY DEFINER RPC to place a customer order atomically
-- Date: 2026-07-05
--
-- Bug fixed: on a brand-new device, placing an order shows "Active session
-- not found. Please scan the QR code again." even when the session clearly
-- exists (confirmed by screenshot: cart total calculated correctly, but the
-- order can't be placed).
--
-- Root cause: src/actions/place-order.ts previously did several direct
-- table operations as the anonymous customer:
--   1. SELECT ... FROM sessions (blocked by "Customer manage own session",
--      which requires an "x-customer-token" request header this server
--      action never sets -- same bug as the two earlier migrations)
--   2. INSERT INTO orders (blocked by "Customer place and read own orders",
--      which calls is_active_customer_session(session_id, <same header>) --
--      also always false for this server action)
--   3. INSERT INTO order_items (blocked by "Customer view and place order
--      items", which has the identical header dependency via a subquery on
--      orders)
-- All three rely on the same fragile custom-header RLS pattern, so a
-- genuine anonymous customer can never place an order at all -- they were
-- just stopped at step 1 before reaching steps 2 and 3.
--
-- Fix: move the whole order-placement flow (session lookup, server-side
-- price verification, order + order_items insert, table occupancy update,
-- session running-total update) into a single SECURITY DEFINER function, so
-- none of it depends on the header-based RLS checks. This mirrors the same
-- fix already applied to session creation in 20260705_create_session_rpc.sql.
--
-- 2026-07-05 update: removed the PERFORM public.increment_menu_item_order_count(...)
-- call that was in the first version of this migration. That function was
-- never actually created in this database -- it only ever existed as a
-- draft in docs/migrations/add_order_count_to_menu_items.sql, which was
-- never applied. Calling a non-existent function inside this now-atomic
-- transaction aborted the whole thing (order + order_items rolled back),
-- surfacing as "Failed to place order in kitchen queue." The app doesn't
-- need it anyway -- popular-dish ranking is computed live from order_items
-- via get_popular_dishes(), not from any menu_items.order_count column.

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

  -- Look up the caller's active session directly (this function runs as
  -- SECURITY DEFINER, so it bypasses the header-based RLS check entirely).
  SELECT * INTO v_session
  FROM sessions
  WHERE customer_token = p_customer_token
    AND status IN ('ACTIVE', 'PAYMENT_PENDING')
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  -- Validate every item and compute the subtotal using authoritative
  -- database prices (never trust client-supplied prices).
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

  -- Reuse the existing helper RPC (already SECURITY DEFINER, already applied
  -- to this database) for the session running total.
  PERFORM public.increment_session_total(p_session_id => v_session.id, p_amount => v_total);

  RETURN QUERY SELECT v_order_id, v_total;
END;
$$;

COMMENT ON FUNCTION public.place_customer_order(text, jsonb, text) IS
  'Places a customer order end-to-end (session lookup, price verification, order + order_items insert, table occupancy, session total) as a single SECURITY DEFINER transaction, bypassing the header-based RLS checks on sessions/orders/order_items that block genuine anonymous customers.';

GRANT EXECUTE ON FUNCTION public.place_customer_order(text, jsonb, text) TO anon, authenticated;
