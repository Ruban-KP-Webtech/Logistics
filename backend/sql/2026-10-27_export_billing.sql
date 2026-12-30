-- ============================================================================
-- Navami — Export Billing (bills created from an export booking's Rate tab)
--   SELLING  → Tax Invoice to the customer (one per FFR/CHA × Payable By)
--   PURCHASE → Purchase bill from a vendor (one per purchase bill in the booking)
--
-- Run ONCE (safe to re-run):
--   mysql -u root -p navami_new < 2026-10-27_export_billing.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS exp_bills (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  billKind           VARCHAR(10)  NOT NULL,                 -- SELLING | PURCHASE
  party              VARCHAR(5)   NOT NULL DEFAULT 'FFR',   -- FFR | CHA  (applicable to)
  billType           VARCHAR(50)  NULL,                     -- Tax Invoice / Purchase Bill / ...
  billStatus         VARCHAR(20)  NOT NULL DEFAULT 'DRAFT_BILL',   -- DRAFT_BILL | FINAL_BILL | PRINTED_BILL | CANCELLED
  prefix             VARCHAR(10)  NULL,
  billNo             VARCHAR(50)  NULL UNIQUE,              -- given when the bill is finalised
  billSeq            INT NULL,
  financialYear      VARCHAR(4)   NULL,                     -- 2627 = Apr 2026 – Mar 2027
  billDate           DATE NULL,

  -- link to the booking
  bookingId          INT NULL,
  bookingNo          VARCHAR(255) NULL,
  bookingRef         VARCHAR(255) NULL,
  bookingDate        DATE NULL,
  shipmentType       VARCHAR(50)  NULL,

  -- parties
  billFromName       VARCHAR(255) NULL,
  billFromAddress    TEXT NULL,
  billFromGstin      VARCHAR(15)  NULL,
  billToCompanyId    INT NULL,
  billToName         VARCHAR(255) NULL,
  billToBranch       VARCHAR(100) NULL,
  billToAddress      TEXT NULL,
  billToGstin        VARCHAR(15)  NULL,
  billToState        VARCHAR(100) NULL,
  deliveryToName     VARCHAR(255) NULL,
  deliveryToBranch   VARCHAR(100) NULL,
  deliveryToAddress  TEXT NULL,
  vendorInvoiceNo    VARCHAR(100) NULL,                     -- purchase bills: the vendor's own invoice no
  vendorInvoiceDate  DATE NULL,

  -- shipment summary (copied from the booking, editable on the bill)
  mblNo              VARCHAR(255) NULL,
  hblNo              VARCHAR(255) NULL,
  sbNo               VARCHAR(1000) NULL,
  invoiceNo          VARCHAR(1000) NULL,
  containerNos       TEXT NULL,
  noOfContainer      VARCHAR(255) NULL,
  noOfPackages       VARCHAR(255) NULL,
  vessel             VARCHAR(255) NULL,
  voyageNo           VARCHAR(255) NULL,
  placeOfSupply      VARCHAR(100) NULL,
  description        TEXT NULL,

  -- lines + totals
  items              JSON NULL,
  netAmount          DECIMAL(14,2) NOT NULL DEFAULT 0,
  gstAmount          DECIMAL(14,2) NOT NULL DEFAULT 0,
  totalAmount        DECIMAL(14,2) NOT NULL DEFAULT 0,
  roundingMode       VARCHAR(20)  NULL DEFAULT 'NONE',
  amountInWords      VARCHAR(500) NULL,
  taxExemption       TINYINT(1) NOT NULL DEFAULT 0,
  rcm                TINYINT(1) NOT NULL DEFAULT 0,
  isSez              TINYINT(1) NOT NULL DEFAULT 0,
  estimateTdsPer     DECIMAL(5,2) NOT NULL DEFAULT 0,
  estimateTdsAmount  DECIMAL(14,2) NOT NULL DEFAULT 0,
  creditPeriod       INT NOT NULL DEFAULT 0,
  foreignCurr1       VARCHAR(10)  NULL,
  foreignAmount1     DECIMAL(14,2) NULL,
  foreignCurr2       VARCHAR(10)  NULL,
  foreignAmount2     DECIMAL(14,2) NULL,
  remarks            TEXT NULL,
  details            JSON NULL,                            -- anything else (bank account, print format ...)

  cancelReason       TEXT NULL,
  finalizedAt        DATETIME NULL,
  printedAt          DATETIME NULL,
  created_by_id      INT NULL,
  updated_by_id      INT NULL,
  status             TINYINT DEFAULT 1,                    -- 1 active | 2 deleted (recycle bin)
  createdAt          DATETIME NOT NULL,
  updatedAt          DATETIME NOT NULL,
  KEY idx_exp_bills_booking (bookingId),
  KEY idx_exp_bills_date (billDate),
  KEY idx_exp_bills_kind (billKind, party),
  KEY idx_exp_bills_seq (prefix, financialYear, billSeq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
