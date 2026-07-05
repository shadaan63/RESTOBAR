-- Migration: Add atomic session total increment function
-- Date: 2026-07-05
-- Purpose: Fix race condition in session total updates (Audit M1)
-- Related: src/actions/place-order.ts

-- This function atomically increments a session's total_amount, preventing
-- the race condition that occurs with read-modify-write patterns in concurrent orders.

CREATE OR REPLACE FUNCTION increment_session_total(
  p_session_id UUID,
  p_amount NUMERIC
)
RETURNS VOID AS $$
BEGIN
  -- Atomic update - no race condition possible
  UPDATE sessions 
  SET total_amount = COALESCE(total_amount, 0) + p_amount 
  WHERE id = p_session_id;
  
  -- Note: COALESCE handles NULL case if total_amount is initially NULL
  -- The WHERE clause ensures we only update the specific session
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment for documentation
COMMENT ON FUNCTION increment_session_total IS 
  'Atomically increments session total_amount by specified amount. Used by placeOrder to prevent race conditions.';

-- Rollback command:
-- DROP FUNCTION IF EXISTS increment_session_total(UUID, NUMERIC);
