-- Migration: Add set_table_occupied RPC to optimize table status updates
-- Purpose: Replace fetch + conditional update with single atomic operation
-- Impact: Reduces 2 roundtrips to 1, prevents race conditions

CREATE OR REPLACE FUNCTION set_table_occupied(p_table_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Update status to OCCUPIED, set occupied_since only if currently NULL
  UPDATE restaurant_tables
  SET 
    status = 'OCCUPIED',
    occupied_since = COALESCE(occupied_since, NOW())
  WHERE id = p_table_id;
END;
$$;

-- Grant execute permission to authenticated users (customer + admin access)
GRANT EXECUTE ON FUNCTION set_table_occupied(uuid) TO authenticated;

COMMENT ON FUNCTION set_table_occupied IS 
  'Sets table status to OCCUPIED and initializes occupied_since if not already set. Used when placing orders.';
