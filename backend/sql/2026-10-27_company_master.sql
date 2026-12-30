-- ============================================================================
-- Navami — Company master (Shipper, Consignee, Forwarder, CHA, Transporter,
-- Liner, Coloader, Notify Party, Overseas Agent, CFS …)
--
-- One company can have many branches. A branch = one city with its own GSTIN,
-- so a company can have only ONE branch per city.
--
-- Run ONCE (safe to re-run):
--   mysql -u root -p navami_new < 2026-10-27_company_master.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS companies (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  companyName    VARCHAR(255) NOT NULL,
  companyCode    VARCHAR(50)  NULL,                 -- short name, optional
  companyTypes   JSON NULL,                         -- ["SHIPPER","CONSIGNEE",...]
  panNo          VARCHAR(20)  NULL,
  website        VARCHAR(255) NULL,
  remarks        TEXT NULL,
  isActive       TINYINT(1) NOT NULL DEFAULT 1,
  created_by_id  INT NULL,
  updated_by_id  INT NULL,
  status         TINYINT DEFAULT 1,                 -- 1 active | 2 deleted (recycle bin)
  createdAt      DATETIME NOT NULL,
  updatedAt      DATETIME NOT NULL,
  KEY idx_companies_name (companyName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS company_branches (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  companyId      INT NOT NULL,
  city           VARCHAR(100) NOT NULL,             -- the branch name shown in bookings
  state          VARCHAR(100) NULL,
  country        VARCHAR(100) NULL DEFAULT 'INDIA',
  pincode        VARCHAR(20)  NULL,
  address        TEXT NULL,
  gstin          VARCHAR(15)  NULL,                 -- one GSTIN per city
  contactPerson  VARCHAR(255) NULL,
  phone          VARCHAR(50)  NULL,
  email          VARCHAR(255) NULL,
  isDefault      TINYINT(1) NOT NULL DEFAULT 0,
  created_by_id  INT NULL,
  updated_by_id  INT NULL,
  status         TINYINT DEFAULT 1,                 -- 1 active | 2 removed
  createdAt      DATETIME NOT NULL,
  updatedAt      DATETIME NOT NULL,
  KEY idx_company_branches_company (companyId),
  KEY idx_company_branches_gstin (gstin),
  CONSTRAINT fk_company_branches_company FOREIGN KEY (companyId)
    REFERENCES companies (id) ON DELETE CASCADE        -- purging a company removes its branches
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
