-- Migration: Add reviews table for customer feedback
-- Created: 2026-07-03
-- Description: Stores customer ratings and reviews after dining completion

-- Create reviews table
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  table_id UUID NOT NULL REFERENCES restaurant_tables(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  customer_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes
CREATE INDEX idx_reviews_restaurant_id ON reviews(restaurant_id);
CREATE INDEX idx_reviews_session_id ON reviews(session_id);
CREATE INDEX idx_reviews_table_id ON reviews(table_id);
CREATE INDEX idx_reviews_rating ON reviews(rating);
CREATE INDEX idx_reviews_created_at ON reviews(created_at DESC);

-- Create unique constraint: one review per session
CREATE UNIQUE INDEX idx_reviews_unique_session ON reviews(session_id);

-- Add RLS policies
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can insert reviews (no authentication required for customers)
CREATE POLICY "Anyone can create reviews"
  ON reviews
  FOR INSERT
  WITH CHECK (true);

-- Policy: Staff can view all reviews for their restaurant
CREATE POLICY "Staff can view reviews for their restaurant"
  ON reviews
  FOR SELECT
  USING (
    restaurant_id IN (
      SELECT restaurant_id FROM staff
      WHERE auth_user_id = auth.uid()
    )
  );

-- Policy: Anyone can view reviews (for future public display)
CREATE POLICY "Anyone can view reviews"
  ON reviews
  FOR SELECT
  USING (true);

-- Add trigger for updated_at
CREATE TRIGGER update_reviews_updated_at
  BEFORE UPDATE ON reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add comment
COMMENT ON TABLE reviews IS 'Customer ratings and reviews after dining completion';
COMMENT ON COLUMN reviews.rating IS 'Star rating from 1 to 5';
COMMENT ON COLUMN reviews.comment IS 'Optional text feedback from customer';
