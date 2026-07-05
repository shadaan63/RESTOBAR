-- Migration: Add increment_review RPC function
-- Date: 2026-07-05
-- Purpose: Document the review counter increment function (Audit L3)
-- Related: src/actions/submit-review.ts

-- This function atomically increments the review count for a specific star rating (1-5).
-- It's used when customers submit reviews to track rating distribution.

-- Note: This function may already exist in the live database. This migration
-- documents it for the repository. If it doesn't exist, this will create it.

CREATE OR REPLACE FUNCTION increment_review(star INTEGER)
RETURNS VOID AS $$
BEGIN
  -- Validate star rating is between 1 and 5
  IF star < 1 OR star > 5 THEN
    RAISE EXCEPTION 'Star rating must be between 1 and 5, got %', star;
  END IF;
  
  -- Atomically increment the count for this star rating
  -- The reviews table should have rows with id 1-5 representing star levels
  UPDATE reviews 
  SET count = count + 1 
  WHERE id = star;
  
  -- Note: If the row doesn't exist, the update silently succeeds with 0 rows affected
  -- Consider adding an INSERT ... ON CONFLICT if you want to ensure the row exists
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Add comment for documentation
COMMENT ON FUNCTION increment_review IS 
  'Atomically increments the review count for a specific star rating (1-5). Used by submitReview action.';

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION increment_review(INTEGER) TO authenticated;

-- Rollback command:
-- DROP FUNCTION IF EXISTS increment_review(INTEGER);

-- Note: The reviews table structure should be:
-- CREATE TABLE IF NOT EXISTS reviews (
--   id INTEGER PRIMARY KEY,  -- Star level (1-5)
--   count BIGINT DEFAULT 0   -- Number of reviews at this level
-- );
-- 
-- With initial data:
-- INSERT INTO reviews (id, count) VALUES (1, 0), (2, 0), (3, 0), (4, 0), (5, 0)
-- ON CONFLICT (id) DO NOTHING;
