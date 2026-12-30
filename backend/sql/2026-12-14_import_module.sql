-- Import module (Import → Booking IMP / Billing CHA / Bill of Entry)
-- Run once in phpMyAdmin (SQL tab) on the app database. Safe to run again.
--
--   1. imp_bookings  — same columns as exp_bookings + billOfEntries (Bill of Entry tab)
--   2. exp_bills     — bookingModule (EXP / IMP) so one bill table and one bill-number series
--                      serve both Export Billing and Import Billing; beNo for import bills

-- ── 1. Import bookings ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS imp_bookings LIKE exp_bookings;

SET @db = DATABASE();

-- billOfEntries (JSON list of bills of entry)
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'imp_bookings' AND COLUMN_NAME = 'billOfEntries') = 0,
  'ALTER TABLE imp_bookings ADD COLUMN billOfEntries LONGTEXT NULL AFTER shippingBills',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- beNo holds every BE number of the booking (comma list) → wider
ALTER TABLE imp_bookings MODIFY COLUMN beNo VARCHAR(1000) NULL;


-- ── 2. Bills: which booking table a bill belongs to ─────────────────────────
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'exp_bills' AND COLUMN_NAME = 'bookingModule') = 0,
  'ALTER TABLE exp_bills ADD COLUMN bookingModule VARCHAR(5) NOT NULL DEFAULT ''EXP'' AFTER details',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'exp_bills' AND COLUMN_NAME = 'beNo') = 0,
  'ALTER TABLE exp_bills ADD COLUMN beNo VARCHAR(1000) NULL AFTER sbNo',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'exp_bills' AND INDEX_NAME = 'idx_exp_bills_module_booking') = 0,
  'CREATE INDEX idx_exp_bills_module_booking ON exp_bills (bookingModule, bookingId)',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- every bill made so far came from an export booking
UPDATE exp_bills SET bookingModule = 'EXP' WHERE bookingModule IS NULL OR bookingModule = '';
