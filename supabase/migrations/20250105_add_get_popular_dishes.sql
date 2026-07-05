-- Migration: Add get_popular_dishes RPC to eliminate JS aggregation and query limit
-- Purpose: Replace client-side aggregation of order_items with database-level GROUP BY
-- Impact: Eliminates .limit(500) cap, reduces data transfer, improves performance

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

-- Grant execute permission to authenticated users (admin dashboard access)
GRANT EXECUTE ON FUNCTION get_popular_dishes(integer) TO authenticated;

COMMENT ON FUNCTION get_popular_dishes IS 
  'Aggregates order items by menu item, returns top N most popular dishes. Used by admin dashboard.';
