-- Add business hours to restaurants table
-- This allows restricting reservation time slots to operating hours

ALTER TABLE restaurants
ADD COLUMN opening_time TIME DEFAULT '09:00:00',
ADD COLUMN closing_time TIME DEFAULT '23:00:00',
ADD COLUMN enable_reservation_limit BOOLEAN DEFAULT true,
ADD COLUMN max_reservation_capacity INTEGER DEFAULT 10;

-- Add comment for documentation
COMMENT ON COLUMN restaurants.opening_time IS 'Restaurant opening time (24-hour format)';
COMMENT ON COLUMN restaurants.closing_time IS 'Restaurant closing time (24-hour format)';
COMMENT ON COLUMN restaurants.enable_reservation_limit IS 'Whether to enforce max reservation capacity per date';
COMMENT ON COLUMN restaurants.max_reservation_capacity IS 'Maximum number of reservations allowed per date';

-- Set default values for existing restaurant
UPDATE restaurants
SET 
  opening_time = '09:00:00',
  closing_time = '23:00:00',
  enable_reservation_limit = true,
  max_reservation_capacity = 10
WHERE opening_time IS NULL;
