-- ============================================================================
-- Fix every table whose `id` is not AUTO_INCREMENT (and/or not the primary key).
--
-- Symptom: "Field 'id' doesn't have a default value" on create, or
--          "#1062 Duplicate entry '0' for key PRIMARY", or a History tab that stays empty.
-- Seen so far on exp_bookings, activityLogs and the buy rate tables — this fixes them all at once.
--
-- For each such table it:
--   1. gives rows stuck at id 0 / NULL new numbers after the highest id (other ids are not touched)
--   2. makes `id` the primary key (if the table has none) and AUTO_INCREMENT
-- and lists what it changed. Safe to re-run: a second run finds nothing to fix.
--   mysql -u root -p navami_new < 2026-11-12_fix_all_id_columns.sql   (or paste into phpMyAdmin → SQL)
--   phpMyAdmin: if it still complains about FOREIGN_KEY_CHECKS, untick "Enable foreign key checks" under the box.
-- ============================================================================

DROP PROCEDURE IF EXISTS navami_fix_ids;
DELIMITER $$
CREATE PROCEDURE navami_fix_ids()
BEGIN
  DECLARE done INT DEFAULT 0;
  DECLARE t VARCHAR(64);
  DECLARE pk_any INT;
  DECLARE pk_on_id INT;
  DECLARE cur CURSOR FOR SELECT tbl FROM navami_todo;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

  -- the list is copied first, so altering tables can't disturb the loop
  DROP TEMPORARY TABLE IF EXISTS navami_todo;
  CREATE TEMPORARY TABLE navami_todo (tbl VARCHAR(64));
  INSERT INTO navami_todo
    SELECT c.TABLE_NAME
    FROM information_schema.COLUMNS c
    JOIN information_schema.TABLES tb ON tb.TABLE_SCHEMA = c.TABLE_SCHEMA AND tb.TABLE_NAME = c.TABLE_NAME AND tb.TABLE_TYPE = 'BASE TABLE'
    WHERE c.TABLE_SCHEMA = DATABASE() AND c.COLUMN_NAME = 'id' AND c.EXTRA NOT LIKE '%auto_increment%';

  DELETE FROM navami_fixed;

  OPEN cur;
  fix_loop: LOOP
    FETCH cur INTO t;
    IF done THEN LEAVE fix_loop; END IF;

    SELECT COUNT(*) INTO pk_any FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = t AND INDEX_NAME = 'PRIMARY';
    SELECT COUNT(*) INTO pk_on_id FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = t AND INDEX_NAME = 'PRIMARY' AND COLUMN_NAME = 'id';

    -- 1. rows at id 0 / NULL → numbers after the current highest id
    SET @mx = 0;
    SET @sql = CONCAT('SELECT COALESCE(MAX(id), 0) INTO @mx FROM `', t, '`');
    PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
    SET @n = @mx;
    SET @sql = CONCAT('UPDATE `', t, '` SET id = (@n := @n + 1) WHERE id IS NULL OR id = 0');
    PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
    SET @renum = @n - @mx;

    -- 2. primary key + auto-increment
    IF pk_on_id > 0 THEN
      SET @sql = CONCAT('ALTER TABLE `', t, '` MODIFY id INT NOT NULL AUTO_INCREMENT');
      SET @what = 'made AUTO_INCREMENT';
    ELSEIF pk_any = 0 THEN
      SET @sql = CONCAT('ALTER TABLE `', t, '` MODIFY id INT NOT NULL AUTO_INCREMENT, ADD PRIMARY KEY (id)');
      SET @what = 'added PRIMARY KEY + AUTO_INCREMENT';
    ELSE
      -- primary key is on another column: id only needs its own key to auto-increment
      SET @sql = CONCAT('ALTER TABLE `', t, '` MODIFY id INT NOT NULL AUTO_INCREMENT, ADD UNIQUE KEY navami_uk_id (id)');
      SET @what = 'added UNIQUE KEY + AUTO_INCREMENT';
    END IF;
    PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

    INSERT INTO navami_fixed VALUES (t, @renum, @what);
  END LOOP;
  CLOSE cur;

  DROP TEMPORARY TABLE IF EXISTS navami_todo;
  -- no SELECT in here: phpMyAdmin breaks ("Commands out of sync") when a procedure returns rows
END$$
DELIMITER ;

-- what was fixed is kept in a small table and shown after the call
CREATE TABLE IF NOT EXISTS navami_fixed (table_name VARCHAR(64), rows_renumbered INT, change_made VARCHAR(100));
CALL navami_fix_ids();
DROP PROCEDURE IF EXISTS navami_fix_ids;

SELECT IF(COUNT(*) = 0, 'Nothing to fix - every id column already auto-increments', CONCAT(COUNT(*), ' table(s) fixed')) AS result,
       GROUP_CONCAT(CONCAT(table_name, ': ', change_made, IF(rows_renumbered > 0, CONCAT(' (', rows_renumbered, ' row(s) renumbered)'), '')) SEPARATOR ' | ') AS details
FROM navami_fixed;
DROP TABLE IF EXISTS navami_fixed;
