-- ============================================================================
-- Ports / locations (UN/LOCODE) for the Origin / Destination / POL / POD dropdowns.
--   Rows are added automatically the first time a port is searched (FreightUtils
--   UN/LOCODE API, key in backend .env as FREIGHTUTILS_API_KEY) and can be added
--   or edited by hand in Masters → Ports.
--
-- Run ONCE in phpMyAdmin (SQL tab). Safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS ports (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  locode       VARCHAR(10)  NULL,
  name         VARCHAR(255) NOT NULL,
  country      VARCHAR(2)   NULL,
  countryName  VARCHAR(255) NULL,
  subdivision  VARCHAR(10)  NULL,
  functions    VARCHAR(255) NULL,
  lat          DECIMAL(9,5) NULL,
  lon          DECIMAL(9,5) NULL,
  source       VARCHAR(20)  NOT NULL DEFAULT 'UNLOCODE',
  usageCount   INT          NOT NULL DEFAULT 0,
  status       TINYINT      NOT NULL DEFAULT 1,
  createdAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ports_locode (locode),
  KEY idx_ports_name (name),
  KEY idx_ports_country (countryName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
