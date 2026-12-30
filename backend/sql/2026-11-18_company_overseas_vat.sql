-- ============================================================================
-- Company Master: DOMESTIC companies keep GSTIN, OVERSEAS companies get a VAT No.
-- Run in phpMyAdmin (SQL tab). Works on MySQL and MariaDB; safe to re-run
-- (each column is added only if it is not there yet).
-- ============================================================================

-- companies.companyCategory
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'companyCategory') = 0,
  'ALTER TABLE companies ADD COLUMN companyCategory VARCHAR(20) NOT NULL DEFAULT ''DOMESTIC'' AFTER companyTypes',
  'SELECT ''companyCategory already exists'' AS info');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- company_branches.vatNo
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_branches' AND COLUMN_NAME = 'vatNo') = 0,
  'ALTER TABLE company_branches ADD COLUMN vatNo VARCHAR(50) NULL AFTER gstin',
  'SELECT ''vatNo already exists'' AS info');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- companies already saved with a non-India branch country are most likely overseas: review them in Company Master
SELECT c.id, c.companyName, b.city, b.country
FROM companies c JOIN company_branches b ON b.companyId = c.id AND b.status = 1
WHERE c.status <> 2 AND b.country IS NOT NULL AND UPPER(b.country) NOT IN ('', 'INDIA', 'IN');
