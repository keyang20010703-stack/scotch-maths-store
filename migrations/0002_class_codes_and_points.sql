-- Add per-class join code so students only see their own class
ALTER TABLE classes ADD COLUMN class_code TEXT;

-- Populate clean class codes for existing seeded classes
UPDATE classes SET class_code = '7M1' WHERE name LIKE '%7M1%' AND class_code IS NULL;
UPDATE classes SET class_code = '8M2' WHERE name LIKE '%8M2%' AND class_code IS NULL;
UPDATE classes SET class_code = '9M3' WHERE name LIKE '%9M3%' AND class_code IS NULL;
UPDATE classes SET class_code = 'CLS' || id WHERE class_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_code ON classes(class_code);

-- Update branding to Lyu's Rewards Store and switch currency from Pi Coins to Points
INSERT INTO settings (key, value) VALUES ('store_name', 'Lyu''s Rewards Store')
  ON CONFLICT(key) DO UPDATE SET value = excluded.value;
INSERT INTO settings (key, value) VALUES ('currency_name', 'Points')
  ON CONFLICT(key) DO UPDATE SET value = excluded.value;
INSERT INTO settings (key, value) VALUES ('currency_symbol', 'pts')
  ON CONFLICT(key) DO UPDATE SET value = excluded.value;

-- Remove pi branding from existing pin item
UPDATE items
SET name = 'Scotch Maths Enamel Pin',
    description = 'Limited cardinal & gold maths pin.'
WHERE name LIKE '%π%';

-- Remove food-related items from active catalog and replace with non-food classroom rewards
UPDATE items
SET archived = 1, active = 0
WHERE category = 'Treats & Prizes'
   OR name LIKE '%Chocolate%'
   OR name LIKE '%Treat%'
   OR name LIKE '%Snack%';

-- Ensure two fresh non-food replacement items exist if not already present
INSERT INTO items (name, description, category, price, stock, image_url, icon_key, accent_color, featured, active, archived, created_at, updated_at)
SELECT 'Partner Choice Pass', 'Pick your partner for a class task.', 'Class Privileges', 30, 10, NULL, 'users', 'cardinal', 0, 1, 0, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM items WHERE name = 'Partner Choice Pass' AND archived = 0);

INSERT INTO items (name, description, category, price, stock, image_url, icon_key, accent_color, featured, active, archived, created_at, updated_at)
SELECT 'Skip 1 Warm-Up Question', 'Pass on one daily warm-up question.', 'Homework Passes', 15, 18, NULL, 'zap', 'gold', 0, 1, 0, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM items WHERE name = 'Skip 1 Warm-Up Question' AND archived = 0);

-- Replace any seeded food-related order snapshot with non-food Partner Choice Pass
UPDATE orders
SET item_name = 'Partner Choice Pass',
    item_icon_key = 'users',
    student_note = 'For Friday group project'
WHERE item_name LIKE '%Chocolate%' OR item_name LIKE '%Treat%' OR item_name LIKE '%Snack%';

UPDATE transactions
SET reason = 'Redeemed: Partner Choice Pass'
WHERE reason LIKE '%Chocolate%' OR reason LIKE '%Treat%' OR reason LIKE '%Snack%';
