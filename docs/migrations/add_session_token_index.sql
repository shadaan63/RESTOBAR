-- Migration: Add index on sessions.customer_token
-- Date: 2026-07-05
-- Purpose: Optimize customer page load queries (Phase 2 - Performance)
-- Related: Every customer-facing page queries by customer_token

-- Every customer page load queries sessions by customer_token to fetch the active session.
-- Without an index, this results in a sequential scan of the entire sessions table.
-- This index enables O(log n) lookups instead of O(n) scans.

-- Performance impact:
-- - Before: Sequential scan of all sessions (slow with large datasets)
-- - After: Index seek (fast, constant time regardless of table size)

CREATE INDEX IF NOT EXISTS idx_sessions_customer_token 
ON sessions(customer_token);

-- Add comment for documentation
COMMENT ON INDEX idx_sessions_customer_token IS 
  'Optimizes customer session lookups by token. Used on every customer page load.';

-- Rollback command:
-- DROP INDEX IF EXISTS idx_sessions_customer_token;

-- Verification query (run in Supabase SQL editor):
-- EXPLAIN ANALYZE
-- SELECT * FROM sessions 
-- WHERE customer_token = 'cust_example123' 
-- AND status IN ('ACTIVE', 'PAYMENT_PENDING')
-- ORDER BY created_at DESC 
-- LIMIT 1;
-- 
-- Should show "Index Scan using idx_sessions_customer_token" instead of "Seq Scan"
