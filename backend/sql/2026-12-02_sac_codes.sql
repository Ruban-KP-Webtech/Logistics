-- ============================================================================
-- SAC (Service Accounting Code) list for the charge type forms, kept in
-- Masters → Dropdown Options (type SAC_CODE). Add / rename / deactivate codes there.
-- Run in phpMyAdmin (SQL tab). Safe to re-run: existing codes are skipped.
-- ============================================================================

INSERT IGNORE INTO masters (type, name, status, createdAt, updatedAt) VALUES
  ('SAC_CODE', '996511', 1, NOW(), NOW()),
  ('SAC_CODE', '996521', 1, NOW(), NOW()),
  ('SAC_CODE', '996711', 1, NOW(), NOW()),
  ('SAC_CODE', '996712', 1, NOW(), NOW()),
  ('SAC_CODE', '996713', 1, NOW(), NOW()),
  ('SAC_CODE', '996719', 1, NOW(), NOW()),
  ('SAC_CODE', '996791', 1, NOW(), NOW()),
  ('SAC_CODE', '996799', 1, NOW(), NOW()),
  ('SAC_CODE', '998519', 1, NOW(), NOW());

SELECT name AS sac_code, status FROM masters WHERE type = 'SAC_CODE' ORDER BY name;
