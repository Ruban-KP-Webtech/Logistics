-- ============================================================================
-- History tabs (Booking / Billing / Bill of Lading) read from `activityLogs`.
-- If that table is missing, or is an older copy without some columns, every
-- history entry fails to save and the History tab stays empty.
-- This makes sure the table and all its columns exist.  Safe to re-run.
--   mysql -u root -p navami_new < 2026-11-11_activity_logs_check.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS activityLogs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  employeeId  INT NULL,
  module      VARCHAR(255) NOT NULL,
  action      VARCHAR(255) NOT NULL,
  recordId    INT NULL,
  description VARCHAR(1000) NULL,
  meta        LONGTEXT NULL,
  ip          VARCHAR(255) NULL,
  createdAt   DATETIME NOT NULL,
  KEY idx_al_module (module),
  KEY idx_al_action (action),
  KEY idx_al_employee (employeeId),
  KEY idx_al_created (createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DROP PROCEDURE IF EXISTS navami_add_col;
DELIMITER $$
CREATE PROCEDURE navami_add_col(IN tbl VARCHAR(64), IN col VARCHAR(64), IN def TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', def);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;

CALL navami_add_col('activityLogs', 'employeeId',  'INT NULL');
CALL navami_add_col('activityLogs', 'module',      "VARCHAR(255) NOT NULL DEFAULT ''");
CALL navami_add_col('activityLogs', 'action',      "VARCHAR(255) NOT NULL DEFAULT ''");
CALL navami_add_col('activityLogs', 'recordId',    'INT NULL');
CALL navami_add_col('activityLogs', 'description', 'VARCHAR(1000) NULL');
CALL navami_add_col('activityLogs', 'meta',        'LONGTEXT NULL');
CALL navami_add_col('activityLogs', 'ip',          'VARCHAR(255) NULL');
CALL navami_add_col('activityLogs', 'createdAt',   'DATETIME NULL');

-- id must be the primary key and auto-increment, or every insert after the first fails
SET @ai = (SELECT EXTRA FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activityLogs' AND COLUMN_NAME = 'id');
SET @pk = (SELECT COUNT(*) FROM information_schema.STATISTICS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activityLogs' AND INDEX_NAME = 'PRIMARY');

-- old rows may all share id 0: number them 1, 2, 3 … before adding the key
SET @n := 0;
SET @ddl = IF(@pk = 0, 'UPDATE activityLogs SET id = (@n := @n + 1) ORDER BY createdAt', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@ai LIKE '%auto_increment%', 'SELECT 1',
           IF(@pk = 0, 'ALTER TABLE activityLogs MODIFY id INT NOT NULL AUTO_INCREMENT, ADD PRIMARY KEY (id)',
                       'ALTER TABLE activityLogs MODIFY id INT NOT NULL AUTO_INCREMENT'));
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

DROP PROCEDURE IF EXISTS navami_add_col;

-- what the History tab should be finding (latest booking entries)
SELECT id, employeeId, module, action, recordId, description, createdAt
FROM activityLogs WHERE module IN ('EXP_BOOKING', 'EXP_BILL', 'EXP_BL') ORDER BY id DESC LIMIT 10;
