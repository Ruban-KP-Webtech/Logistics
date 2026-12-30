-- ============================================================================
-- Navami — Export module tables
-- Run ONCE on the navami_new database (MySQL 5.7+/8.x or MariaDB 10.3+).
-- Safe to re-run: tables are created only if missing, columns only if missing.
--
--   mysql -u root -p navami_new < 2026-10-26_export_module.sql
-- ============================================================================

-- helper: add a column only when it does not exist yet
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


-- ─── 1. Export bookings ─────────────────────────────────────────────────────
-- Main fields are real columns (list + search). Every other form field lives in
-- `details` (JSON) and each tab grid is its own JSON column.

CREATE TABLE IF NOT EXISTS exp_bookings (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  quotationId       INT NULL,
  bookingNo         VARCHAR(255) NULL UNIQUE,
  bookingRef        VARCHAR(255) NULL,
  bookingDate       DATE NULL,
  shipper           VARCHAR(255) NOT NULL,
  consignee         VARCHAR(255) NOT NULL,
  status            TINYINT DEFAULT 1,
  created_by_id     INT NULL,
  updated_by_id     INT NULL,
  createdAt         DATETIME NOT NULL,
  updatedAt         DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- make sure id is auto-numbered (a table created by hand / imported may be missing it)
SET @ai := (SELECT EXTRA FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'exp_bookings' AND COLUMN_NAME = 'id');
SET @ddl := IF(@ai LIKE '%auto_increment%', 'DO 0', 'ALTER TABLE exp_bookings MODIFY id INT NOT NULL AUTO_INCREMENT');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- base columns (in case the table was created by hand without them)
CALL navami_add_col('exp_bookings', 'quotationId',       'INT NULL');
CALL navami_add_col('exp_bookings', 'bookingNo',         'VARCHAR(255) NULL UNIQUE');
CALL navami_add_col('exp_bookings', 'bookingRef',        'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'bookingDate',       'DATE NULL');
CALL navami_add_col('exp_bookings', 'status',            'TINYINT DEFAULT 1');
CALL navami_add_col('exp_bookings', 'created_by_id',     'INT NULL');
CALL navami_add_col('exp_bookings', 'updated_by_id',     'INT NULL');
CALL navami_add_col('exp_bookings', 'createdAt',         'DATETIME NULL');
CALL navami_add_col('exp_bookings', 'updatedAt',         'DATETIME NULL');

-- identifiers
CALL navami_add_col('exp_bookings', 'indentNo',          'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'invoiceNo',         'VARCHAR(1000) NULL');
CALL navami_add_col('exp_bookings', 'sbNo',              'VARCHAR(1000) NULL');
CALL navami_add_col('exp_bookings', 'beNo',              'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'hblHawbNo',         'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'mblMawbNo',         'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'linerBkNo',         'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'linerBkgDate',      'DATE NULL');
CALL navami_add_col('exp_bookings', 'companyType',       'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'shipmentType',      'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'template',          'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'bookingStatus',     "VARCHAR(30) NULL DEFAULT 'DRAFT'");

-- parties
CALL navami_add_col('exp_bookings', 'shipperBranch',           'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'shipperRef',              'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'consigneeBranch',         'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'consigneeRef',            'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'forwarder',               'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'forwarderRef',            'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'liner',                   'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'linerBranch',             'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'notifyParty',             'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'customHouseAgent',        'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'customHouseAgentRef',     'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'transporter',             'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'transporterRef',          'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'overseasAgent',           'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'overseasAgentRef',        'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'containerFreightStation', 'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'bookingParty',            'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'salesContact',            'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'customerCare',            'VARCHAR(255) NULL');

-- vessel / route / shipment
CALL navami_add_col('exp_bookings', 'vesselName',        'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'voyageNo',          'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'vesselCutOffDate',  'VARCHAR(25) NULL');   -- date + time from the form
CALL navami_add_col('exp_bookings', 'placeOfReceipt',    'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'placeOfDelivery',   'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'originPort',        'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'destinationPort',   'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'preCarriageBy',     'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'noOfPackages',      'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'packageType',       'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'cargoType',         'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'grossWt',           'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'netWt',             'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'wtUnit',            "VARCHAR(20) NULL DEFAULT 'KGS'");
CALL navami_add_col('exp_bookings', 'volumeCbm',         'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'natureOfContract',  'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'cargoReceivedDate', 'DATE NULL');
CALL navami_add_col('exp_bookings', 'noOfContainer',     'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'commodity',         'TEXT NULL');
CALL navami_add_col('exp_bookings', 'remarks',           'TEXT NULL');
CALL navami_add_col('exp_bookings', 'ataDate',           'DATE NULL');
CALL navami_add_col('exp_bookings', 'atdDate',           'DATE NULL');

-- cancel / CHA completed
CALL navami_add_col('exp_bookings', 'cancelReason',      'TEXT NULL');
CALL navami_add_col('exp_bookings', 'cancelledAt',       'DATETIME NULL');
CALL navami_add_col('exp_bookings', 'cancelledBy',       'VARCHAR(255) NULL');
CALL navami_add_col('exp_bookings', 'chaCompleted',      'TINYINT(1) NOT NULL DEFAULT 0');
CALL navami_add_col('exp_bookings', 'chaCompletedAt',    'DATETIME NULL');
CALL navami_add_col('exp_bookings', 'chaCompletedBy',    'VARCHAR(255) NULL');

-- all other form fields + the tab grids (JSON)
CALL navami_add_col('exp_bookings', 'details',               'JSON NULL');
CALL navami_add_col('exp_bookings', 'invoices',              'JSON NULL');
CALL navami_add_col('exp_bookings', 'shippingBills',         'JSON NULL');
CALL navami_add_col('exp_bookings', 'containers',            'JSON NULL');
CALL navami_add_col('exp_bookings', 'packageLines',          'JSON NULL');
CALL navami_add_col('exp_bookings', 'transports',            'JSON NULL');
CALL navami_add_col('exp_bookings', 'transShipments',        'JSON NULL');
CALL navami_add_col('exp_bookings', 'internalDocs',          'JSON NULL');
CALL navami_add_col('exp_bookings', 'customerDocs',          'JSON NULL');
CALL navami_add_col('exp_bookings', 'chargeSets',            'JSON NULL');
CALL navami_add_col('exp_bookings', 'purchaseBills',         'JSON NULL');
CALL navami_add_col('exp_bookings', 'vouchers',              'JSON NULL');
CALL navami_add_col('exp_bookings', 'invoiceMandatoryTypes', 'JSON NULL');
-- older flat rate columns (kept so existing rows still load)
CALL navami_add_col('exp_bookings', 'sellingCharges',        'JSON NULL');
CALL navami_add_col('exp_bookings', 'purchaseCharges',       'JSON NULL');

-- invoice / SB numbers hold comma lists (one booking can have several) → widen
ALTER TABLE exp_bookings MODIFY invoiceNo VARCHAR(1000) NULL;
ALTER TABLE exp_bookings MODIFY sbNo      VARCHAR(1000) NULL;

-- an older model had vesselCutOffDate as DATE — widen it to keep the time part
SET @t := (SELECT DATA_TYPE FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'exp_bookings' AND COLUMN_NAME = 'vesselCutOffDate');
SET @ddl := IF(@t = 'date', 'ALTER TABLE exp_bookings MODIFY vesselCutOffDate VARCHAR(25) NULL', 'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;


-- ─── 2. Vessel master ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vessels (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  vesselCode     VARCHAR(50)  NULL,
  vesselName     VARCHAR(255) NOT NULL,
  vesselImo      VARCHAR(7)   NULL,
  liner          VARCHAR(255) NULL,
  description    TEXT NULL,
  created_by_id  INT NULL,
  updated_by_id  INT NULL,
  status         TINYINT DEFAULT 1,           -- 1 active | 0 inactive | 2 deleted
  createdAt      DATETIME NOT NULL,
  updatedAt      DATETIME NOT NULL,
  KEY idx_vessels_name (vesselName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ─── 3. Export charge types (separate from the Quotation charge_types) ───────
CREATE TABLE IF NOT EXISTS exp_charge_types (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  mode                   VARCHAR(100) NULL,
  chargeName             VARCHAR(255) NOT NULL,
  chargeDescription      TEXT NULL,
  chargeCode             VARCHAR(100) NULL,
  accountingName         VARCHAR(255) NULL,
  ledgerGroup            VARCHAR(100) NULL,
  openingBalanceType     VARCHAR(10)  NULL,      -- Dr / Cr
  ledgerOpeningBalance   VARCHAR(50)  NULL,
  ledgerBalanceDate      DATE NULL,
  applicableTo           VARCHAR(20)  NULL,      -- ALL / EXPORT / IMPORT
  defaultRate            VARCHAR(50)  NULL,
  currency               VARCHAR(10)  NULL,
  sequenceNo             VARCHAR(20)  NULL,
  isActive               VARCHAR(20)  NULL DEFAULT 'ACTIVE',
  gstApplicable          TINYINT(1) NOT NULL DEFAULT 0,
  gstPercent             VARCHAR(10)  NULL,
  shipmentTypes          JSON NULL,              -- ["EXP_SEA_FCL", ...]
  incotermsChargeGroup   VARCHAR(50)  NULL,
  serviceTaxCategory     VARCHAR(50)  NULL,
  payableBy              VARCHAR(10)  NULL,
  serviceAccountingCode  VARCHAR(20)  NULL,      -- SAC
  tdsApplicable          TINYINT(1) NOT NULL DEFAULT 0,
  purchaseBillType       VARCHAR(100) NULL,
  expenseTowards         VARCHAR(100) NULL,
  sellingBillType        VARCHAR(100) NULL,
  buyrateCompanyType     VARCHAR(100) NULL,
  created_by_id          INT NULL,
  updated_by_id          INT NULL,
  status                 TINYINT DEFAULT 1,      -- 1 active | 2 deleted
  createdAt              DATETIME NOT NULL,
  updatedAt              DATETIME NOT NULL,
  KEY idx_exp_charge_types_name (chargeName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


DROP PROCEDURE IF EXISTS navami_add_col;
