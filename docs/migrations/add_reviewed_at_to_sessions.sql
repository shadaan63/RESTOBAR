-- Migration: Add reviewed_at column to sessions table
-- Date: 2026-07-05
-- Purpose: Prevent review spam by tracking if a session has already submitted a review
-- Related: src/actions/submit-review.ts (Audit M7 + L3)

-- This column tracks when a session submitted a review, preventing customers from
-- submitting multiple reviews for the same dining session.

ALTER TABLE sessions 
ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- Add comment for documentation
COMMENT ON COLUMN sessions.reviewed_at IS 
  'Timestamp when customer submitted a review for this session. NULL means no review submitted yet. Used for spam prevention.';

-- Create index to optimize queries that check review status
CREATE INDEX IF NOT EXISTS idx_sessions_reviewed_at 
ON sessions(reviewed_at) 
WHERE reviewed_at IS NOT NULL;

-- Add comment for the index
COMMENT ON INDEX idx_sessions_reviewed_at IS 
  'Partial index for sessions with reviews. Helps with analytics queries on reviewed sessions.';

-- Rollback commands:
-- DROP INDEX IF EXISTS idx_sessions_reviewed_at;
-- ALTER TABLE sessions DROP COLUMN IF EXISTS reviewed_at;

-- Verification query (check existing sessions):
-- SELECT id, customer_token, status, reviewed_at 
-- FROM sessions 
-- ORDER BY created_at DESC 
-- LIMIT 10;
