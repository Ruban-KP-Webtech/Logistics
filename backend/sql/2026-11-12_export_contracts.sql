-- ============================================================================
-- Export → Contract: customer rate contracts with a validity period (from … to …)
--   Quotation → Version → "GET RATES FROM CONTRACT" copies the rate lines of a
--   contract that is valid on the version date.
--
-- Run ONCE in phpMyAdmin (SQL tab) or:  mysql -u root -p navami_new < 2026-11-12_export_contracts.sql
-- Safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS exp_contracts (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  contractNo       VARCHAR(50)  NULL,
  contractName     VARCHAR(255) NULL,
  company          VARCHAR(255) NULL,          -- customer; empty = any customer
  shipmentType     VARCHAR(50)  NULL,          -- empty = any
  originPort       VARCHAR(255) NULL,          -- empty = any
  destinationPort  VARCHAR(255) NULL,          -- empty = any
  liner            VARCHAR(255) NULL,
  validFrom        DATE NOT NULL,
  validTo          DATE NOT NULL,
  rateLines        LONGTEXT NULL,              -- JSON array of rate lines
  remarks          TEXT NULL,
  created_by_id    INT NULL,
  updated_by_id    INT NULL,
  status           TINYINT NOT NULL DEFAULT 1, -- 1 active, 2 deleted
  createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exp_contracts_valid (validFrom, validTo),
  KEY idx_exp_contracts_company (company)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
