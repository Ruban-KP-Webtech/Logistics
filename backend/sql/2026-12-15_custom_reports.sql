-- Masters → Custom Report: saved report set-ups (admins only)
-- Run once in phpMyAdmin (SQL tab). Safe to run again. (The backend also creates it on start if it is missing.)

CREATE TABLE IF NOT EXISTS custom_reports (
  id             INT NOT NULL AUTO_INCREMENT,
  name           VARCHAR(150) NOT NULL,
  source         VARCHAR(40)  NOT NULL,
  config         LONGTEXT NULL,
  created_by_id  INT NULL,
  updated_by_id  INT NULL,
  status         TINYINT NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_custom_reports_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
