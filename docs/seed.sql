-- PostgreSQL Development Seed Data
-- Target: Supabase / PostgreSQL 15+
-- Restaurant Management System Schema v2.0

-- Clear existing seed-friendly data to prevent duplication
DELETE FROM audit_logs;
DELETE FROM reservations;
DELETE FROM payments;
DELETE FROM order_items;
DELETE FROM orders;
DELETE FROM sessions;
DELETE FROM menu_items;
DELETE FROM categories;
DELETE FROM staff;
DELETE FROM restaurant_tables;
DELETE FROM restaurants;

-- ============================================================================
-- 1. INSERT RESTAURANT
-- ============================================================================
INSERT INTO restaurants (id, name, slug, email, phone, address, logo_url, banner_url, currency, tax_percentage, timezone, is_active)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Spice & Stone Bistro',
  'spice-and-stone',
  'contact@spiceandstone.com',
  '+919876543210',
  '12, Culinary Plaza, Food Street, Bangalore',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=100&auto=format&fit=crop&q=60',
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&auto=format&fit=crop&q=60',
  'INR',
  5.00,
  'Asia/Kolkata',
  true
);

-- ============================================================================
-- 2. INSERT 20 TABLES
-- ============================================================================
INSERT INTO restaurant_tables (id, restaurant_id, table_number, qr_token, capacity, status, x_position, y_position, notes)
VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111111', 1, 'tbl-tok-01', 2, 'FREE', 10, 10, 'Window seat'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111111', 2, 'tbl-tok-02', 2, 'FREE', 10, 20, 'Window seat'),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111111', 3, 'tbl-tok-03', 4, 'FREE', 20, 10, 'Standard booth'),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111111', 4, 'tbl-tok-04', 4, 'FREE', 20, 20, 'Standard booth'),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111111', 5, 'tbl-tok-05', 4, 'FREE', 20, 30, 'Standard booth'),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111111', 6, 'tbl-tok-06', 6, 'FREE', 30, 10, 'Family table'),
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111111', 7, 'tbl-tok-07', 6, 'FREE', 30, 20, 'Family table'),
  ('22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111111', 8, 'tbl-tok-08', 8, 'FREE', 30, 30, 'Large group table'),
  ('22222222-2222-2222-2222-222222222209', '11111111-1111-1111-1111-111111111111', 9, 'tbl-tok-09', 2, 'FREE', 40, 10, 'Bar counter'),
  ('22222222-2222-2222-2222-222222222210', '11111111-1111-1111-1111-111111111111', 10, 'tbl-tok-10', 2, 'FREE', 40, 20, 'Bar counter'),
  ('22222222-2222-2222-2222-222222222211', '11111111-1111-1111-1111-111111111111', 11, 'tbl-tok-11', 2, 'FREE', 40, 30, 'Bar counter'),
  ('22222222-2222-2222-2222-222222222212', '11111111-1111-1111-1111-111111111111', 12, 'tbl-tok-12', 4, 'FREE', 50, 10, 'Garden table'),
  ('22222222-2222-2222-2222-222222222213', '11111111-1111-1111-1111-111111111111', 13, 'tbl-tok-13', 4, 'FREE', 50, 20, 'Garden table'),
  ('22222222-2222-2222-2222-222222222214', '11111111-1111-1111-1111-111111111111', 14, 'tbl-tok-14', 4, 'FREE', 50, 30, 'Garden table'),
  ('22222222-2222-2222-2222-222222222215', '11111111-1111-1111-1111-111111111111', 15, 'tbl-tok-15', 2, 'FREE', 60, 10, 'Corner cozy'),
  ('22222222-2222-2222-2222-222222222216', '11111111-1111-1111-1111-111111111111', 16, 'tbl-tok-16', 4, 'FREE', 60, 20, 'Cozy area'),
  ('22222222-2222-2222-2222-222222222217', '11111111-1111-1111-1111-111111111111', 17, 'tbl-tok-17', 4, 'FREE', 60, 30, 'Cozy area'),
  ('22222222-2222-2222-2222-222222222218', '11111111-1111-1111-1111-111111111111', 18, 'tbl-tok-18', 6, 'FREE', 70, 10, 'Private dining room'),
  ('22222222-2222-2222-2222-222222222219', '11111111-1111-1111-1111-111111111111', 19, 'tbl-tok-19', 6, 'FREE', 70, 20, 'Private dining room'),
  ('22222222-2222-2222-2222-222222222220', '11111111-1111-1111-1111-111111111111', 20, 'tbl-tok-20', 10, 'FREE', 70, 30, 'Grand banquet table');

-- ============================================================================
-- 3. INSERT 5 STAFF ACCOUNTS (Linked to placeholders for testing)
-- ============================================================================
INSERT INTO staff (id, restaurant_id, auth_user_id, full_name, email, phone, role, is_active)
VALUES
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000001', 'Rajesh Kumar', 'admin@spiceandstone.com', '+919999999901', 'ADMIN', true),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000002', 'Simran Singh', 'manager@spiceandstone.com', '+919999999902', 'MANAGER', true),
  ('33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000003', 'Chef Harpal', 'chef1@spiceandstone.com', '+919999999903', 'KITCHEN', true),
  ('33333333-3333-3333-3333-333333333304', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000004', 'Chef Maria', 'chef2@spiceandstone.com', '+919999999904', 'KITCHEN', true),
  ('33333333-3333-3333-3333-333333333305', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000005', 'Amit Sharma', 'cashier@spiceandstone.com', '+919999999905', 'CASHIER', true);

-- ============================================================================
-- 4. INSERT 8 CATEGORIES
-- ============================================================================
INSERT INTO categories (id, restaurant_id, name, description, image_url, display_order, is_active)
VALUES
  ('44444444-4444-4444-4444-444444444401', '11111111-1111-1111-1111-111111111111', 'Appetizers', 'Delicious finger foods to kickstart your meal', 'https://images.unsplash.com/photo-1541014741259-df529f7f7210?w=300&auto=format&fit=crop&q=60', 1, true),
  ('44444444-4444-4444-4444-444444444402', '11111111-1111-1111-1111-111111111111', 'Soups & Salads', 'Fresh and healthy greens and broths', 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&auto=format&fit=crop&q=60', 2, true),
  ('44444444-4444-4444-4444-444444444403', '11111111-1111-1111-1111-111111111111', 'Main Course (Veg)', 'Rich, traditional vegetarian courses', 'https://images.unsplash.com/photo-1585938338392-50a59970d8ee?w=300&auto=format&fit=crop&q=60', 3, true),
  ('44444444-4444-4444-4444-444444444404', '11111111-1111-1111-1111-111111111111', 'Main Course (Non-Veg)', 'Sumptuous meat and poultry selections', 'https://images.unsplash.com/photo-1603360946369-dc9bb6258143?w=300&auto=format&fit=crop&q=60', 4, true),
  ('44444444-4444-4444-4444-444444444405', '11111111-1111-1111-1111-111111111111', 'Breads & Rice', 'Fragrant basmati and clay-oven tandoor breads', 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?w=300&auto=format&fit=crop&q=60', 5, true),
  ('44444444-4444-4444-4444-444444444406', '11111111-1111-1111-1111-111111111111', 'Desserts', 'Sweet treats and frozen delicacies', 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&auto=format&fit=crop&q=60', 6, true),
  ('44444444-4444-4444-4444-444444444407', '11111111-1111-1111-1111-111111111111', 'Mocktails', 'Freshly blended non-alcoholic mixed drinks', 'https://images.unsplash.com/photo-1536935338788-846bb9981813?w=300&auto=format&fit=crop&q=60', 7, true),
  ('44444444-4444-4444-4444-444444444408', '11111111-1111-1111-1111-111111111111', 'Beverages', 'Chilled sodas, mineral waters and warm teas', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=300&auto=format&fit=crop&q=60', 8, true);

-- ============================================================================
-- 5. INSERT 50 MENU ITEMS
-- ============================================================================
-- Appetizers (1-6)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Paneer Tikka Sufiyana', 'Clay oven grilled cottage cheese cubes in fennel marinade', 290.00, 15, 320, true, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Hara Bhara Kebab', 'Spinach and green pea patties filled with cottage cheese', 240.00, 12, 210, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Dahi Ke Sholay', 'Bread rolls stuffed with spiced hung curd and bell peppers', 260.00, 15, 290, true, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Tandoori Chicken Lal', 'Half chicken marinated in yogurt and traditional spices', 380.00, 20, 410, false, true, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Murgh Malai Tikka', 'Boneless chicken cubes grilled with cheese and cream marinade', 340.00, 18, 380, false, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444401', 'Amritsari Fish Fry', 'Gram-flour battered fish fingers with carom seed flavor', 390.00, 12, 340, false, false, true, 6);

-- Soups & Salads (7-12)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Tomato Basil Shorba', 'Rich Indian tomato broth garnished with fresh coriander', 160.00, 10, 95, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Manchow Soup Veg', 'Spicy Chinese ginger soup topped with crispy noodles', 170.00, 10, 120, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Manchow Soup Chicken', 'Spicy Chinese shredded chicken broth with egg drop', 190.00, 10, 180, false, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Classic Caesar Salad Veg', 'Romaine lettuce, garlic croutons and shaved parmesan cheese', 210.00, 8, 220, true, false, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Grilled Chicken Caesar Salad', 'Classic Caesar salad topped with tandoori grilled chicken breasts', 270.00, 12, 310, false, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444402', 'Kachumber Salad', 'Diced cucumber, tomatoes, onions tossed with lemon juice and salt', 120.00, 5, 45, true, false, true, 6);

-- Main Course (Veg) (13-22)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Paneer Butter Masala', 'Cottage cheese cubes simmered in creamy tomato-cashew gravy', 320.00, 15, 480, true, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Kadhai Paneer', 'Paneer tossed with capsicum and fresh ground kadhai spices', 320.00, 15, 440, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Dal Makhani Shahi', 'Slow-cooked black lentils overnight with butter and fresh cream', 280.00, 20, 510, true, true, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Yellow Dal Double Tadka', 'Yellow lentils tempered twice with cumin, garlic and dry red chilies', 220.00, 10, 290, true, false, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Pindi Chole', 'Spicy chickpeas cooked dry in rich brown spices and raw mango powder', 240.00, 12, 310, true, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Subz Miloni Diwani', 'Seasonal garden vegetables cooked in smooth spinach and cashew gravy', 270.00, 15, 260, true, false, true, 6),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Aloo Gobhi Adraki', 'Dry potatoes and cauliflower florets with plenty of julienned ginger', 230.00, 12, 190, true, false, true, 7),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Malai Kofta Sweet', 'Paneer dumplings stuffed with dry fruits, served in creamy white gravy', 340.00, 18, 540, true, false, true, 8),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Methi Matar Malai', 'Green peas cooked with fresh fenugreek leaves in sweet cream gravy', 290.00, 15, 390, true, false, true, 9),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444403', 'Mix Veg Kolhapuri', 'Assorted vegetables cooked in extremely spicy red coconut gravy', 260.00, 15, 280, true, false, true, 10);

-- Main Course (Non-Veg) (23-32)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Butter Chicken Classic', 'Tandoori chicken pulled off-bone, simmered in sweet butter tomato gravy', 390.00, 15, 590, false, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Kadhai Murgh', 'Boneless chicken cubes tossed with capsicum and fresh coriander seeds', 370.00, 15, 490, false, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Chicken Rara', 'Boneless chicken simmered with chicken minced meat in thick brown gravy', 420.00, 18, 540, false, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Lal Maas Rajasthani', 'Extremely spicy lamb mutton cooked with Mathania dried red chilies', 490.00, 22, 620, false, true, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Mutton Rogan Josh', 'Classic Kashmiri lamb mutton slow cooked in saffron yogurt gravy', 480.00, 20, 580, false, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Mutton Bhuna Gosht', 'Dry roasted mutton pieces cooked in fried onions and ginger-garlic', 490.00, 22, 590, false, false, true, 6),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Goan Fish Curry', 'Fillet of fish simmered in tangy yellow coconut and tamarind curry', 440.00, 15, 390, false, false, true, 7),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Prawn Masala Malabari', 'Fresh sea prawns cooked with coconut milk, curry leaves and green chilies', 470.00, 15, 360, false, false, true, 8),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Egg Curry Masala', 'Boiled fried eggs simmered in onion-tomato home style gravy', 240.00, 10, 280, false, false, true, 9),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444404', 'Bhuna Murgh Masala', 'Pan roasted chicken with whole dry red spices and brown onions', 360.00, 15, 460, false, false, true, 10);

-- Breads & Rice (33-40)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Tandoori Roti Plain', 'Whole wheat flatbread baked in hot clay oven', 40.00, 5, 110, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Butter Naan Classic', 'Refined flour leavened bread coated with white butter', 65.00, 5, 230, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Garlic Butter Naan', 'Clay-oven baked bread flavored with minced garlic and butter', 80.00, 5, 245, true, true, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Lachha Paratha Butter', 'Multi-layered crispy whole wheat flour flatbread with butter', 75.00, 6, 260, true, false, true, 4),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Basmati Steamed Rice', 'Plain boiled premium long grain fragrant basmati rice', 130.00, 8, 205, true, false, true, 5),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Jeera Pea Pulao', 'Basmati rice tossed with roasted cumin seeds and sweet green peas', 170.00, 10, 240, true, false, true, 6),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Subz Dum Biryani', 'Slow cooked rice and vegetables layered with mint and saffron', 290.00, 15, 490, true, true, true, 7),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444405', 'Awadhi Chicken Biryani', 'Classic dum cooked basmati rice with marinated spiced bone chicken', 390.00, 18, 610, false, true, true, 8);

-- Desserts (41-44)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Gulab Jamun Kesar', 'Deep-fried condensed milk dumplings soaked in saffron sugar syrup', 110.00, 5, 290, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Angoori Rasmalai', 'Soft mini cottage cheese balls soaked in sweet cardamon rich milk', 140.00, 5, 240, true, true, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Moong Dal Halwa', 'Rich traditional roasted yellow lentil pudding with clarified butter', 150.00, 8, 380, true, false, true, 3),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444406', 'Kulfi Falooda Malai', 'Creamy home style frozen milk stick with vermicelli and rose syrup', 160.00, 5, 310, true, false, true, 4);

-- Mocktails (45-47)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444407', 'Mint Mojito Virgin', 'Refreshing muddled mint leaves, lime wedges, sugar syrup and club soda', 140.00, 5, 90, true, true, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444407', 'Mango Basil Smash', 'Sweet mango pulp shaken with fresh basil leaves, lemon and tonic water', 160.00, 5, 130, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444407', 'Cranberry Sangria Mocktail', 'Rich cranberry juice, chopped fresh apples and oranges, orange bitters', 180.00, 5, 115, true, false, true, 3);

-- Beverages (48-50)
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, preparation_time, calories, is_veg, is_featured, is_available, display_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444408', 'Masala Chai Kettle', 'Traditional Indian milk tea brewed with cardamom, ginger and cloves', 90.00, 8, 75, true, false, true, 1),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444408', 'Fresh Lime Soda Sweet-Salt', 'Fresh squeezed lime juice with club soda, sugar and black rock salt', 90.00, 4, 85, true, false, true, 2),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444408', 'Himalayan Spring Water', 'Chilled packaged premium natural spring mineral water (1 Liter)', 60.00, 1, 0, true, false, true, 3);

-- ============================================================================
-- 6. INSERT SAMPLE RESERVATIONS
-- ============================================================================
INSERT INTO reservations (restaurant_id, table_id, customer_name, phone, reservation_time, guests, status, notes)
VALUES
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'Arjun Kapoor', '+919998887771', now() + interval '2 hours', 2, 'CONFIRMED', 'Window preference'),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222206', 'Priya Menon', '+919998887772', now() + interval '5 hours', 6, 'PENDING', 'Birthday celebration'),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222208', 'Vikram Rathore', '+919998887773', now() - interval '1 day', 8, 'COMPLETED', 'Corporate meeting');

-- ============================================================================
-- 7. INSERT SAMPLE SESSIONS, ORDERS AND PAYMENTS
-- ============================================================================

-- Active Dining Session on Table 3
INSERT INTO sessions (id, restaurant_id, table_id, customer_name, customer_token, status, started_at, total_amount)
VALUES (
  '55555555-5555-5555-5555-555555555501',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222203',
  'Rohan Mehta',
  'cust-tok-rohan',
  'ACTIVE',
  now() - interval '1 hour',
  1110.00
);

-- Update Table 3 status to OCCUPIED
UPDATE restaurant_tables SET status = 'OCCUPIED' WHERE id = '22222222-2222-2222-2222-222222222203';

-- Order 1 for Rohan's Session
INSERT INTO orders (id, restaurant_id, session_id, order_number, subtotal, tax, total, status, special_notes, placed_at, accepted_at)
VALUES (
  '66666666-6666-6666-6666-666666666601',
  '11111111-1111-1111-1111-111111111111',
  '55555555-5555-5555-5555-555555555501',
  'ORD-SEED-001',
  1057.14,
  52.86,
  1110.00,
  'PREPARING',
  'Make Paneer Tikka spicy',
  now() - interval '45 minutes',
  now() - interval '40 minutes'
);

-- Order Items for Order 1
INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, total_price, notes)
VALUES
  ('66666666-6666-6666-6666-666666666601', (SELECT id FROM menu_items WHERE name = 'Paneer Tikka Sufiyana'), 'Paneer Tikka Sufiyana', 2, 290.00, 580.00, 'Spicy, plenty of onions'),
  ('66666666-6666-6666-6666-666666666601', (SELECT id FROM menu_items WHERE name = 'Dal Makhani Shahi'), 'Dal Makhani Shahi', 1, 280.00, 280.00, NULL),
  ('66666666-6666-6666-6666-666666666601', (SELECT id FROM menu_items WHERE name = 'Garlic Butter Naan'), 'Garlic Butter Naan', 2, 80.00, 160.00, NULL),
  ('66666666-6666-6666-6666-666666666601', (SELECT id FROM menu_items WHERE name = 'Fresh Lime Soda Sweet-Salt'), 'Fresh Lime Soda Sweet-Salt', 1, 90.00, 90.00, 'Mix sweet and salt');

-- Historical Session: Completed and Paid Session on Table 5 yesterday
INSERT INTO sessions (id, restaurant_id, table_id, customer_name, customer_token, status, started_at, completed_at, total_amount)
VALUES (
  '55555555-5555-5555-5555-555555555502',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222205',
  'Kiran Sen',
  'cust-tok-kiran',
  'COMPLETED',
  now() - interval '25 hours',
  now() - interval '24 hours',
  1627.50
);

-- Historical Order
INSERT INTO orders (id, restaurant_id, session_id, order_number, subtotal, tax, total, status, placed_at, accepted_at, served_at)
VALUES (
  '66666666-6666-6666-6666-666666666602',
  '11111111-1111-1111-1111-111111111111',
  '55555555-5555-5555-5555-555555555502',
  'ORD-SEED-002',
  1550.00,
  77.50,
  1627.50,
  'SERVED',
  now() - interval '24 hours 50 minutes',
  now() - interval '24 hours 45 minutes',
  now() - interval '24 hours 20 minutes'
);

INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, total_price, notes)
VALUES
  ('66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Butter Chicken Classic'), 'Butter Chicken Classic', 2, 390.00, 780.00, NULL),
  ('66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Garlic Butter Naan'), 'Garlic Butter Naan', 4, 80.00, 320.00, NULL),
  ('66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Amritsari Fish Fry'), 'Amritsari Fish Fry', 1, 390.00, 390.00, NULL),
  ('66666666-6666-6666-6666-666666666602', (SELECT id FROM menu_items WHERE name = 'Himalayan Spring Water'), 'Himalayan Spring Water', 1, 60.00, 60.00, NULL);

-- Historical Payment
INSERT INTO payments (restaurant_id, session_id, payment_method, transaction_reference, subtotal, tax, discount, total, status, paid_at)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  '55555555-5555-5555-5555-555555555502',
  'UPI',
  'TXN-9876543210',
  1550.00,
  77.50,
  0.00,
  1627.50,
  'SUCCESS',
  now() - interval '24 hours'
);

-- ============================================================================
-- 8. INSERT SAMPLE AUDIT LOGS
-- ============================================================================
INSERT INTO audit_logs (restaurant_id, staff_id, action, entity, entity_id, metadata)
VALUES
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333301', 'CREATE_TABLE', 'restaurant_tables', '22222222-2222-2222-2222-222222222201', '{"table_number": 1, "capacity": 2}'),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333302', 'ACCEPT_ORDER', 'orders', '66666666-6666-6666-6666-666666666601', '{"order_number": "ORD-SEED-001"}');
