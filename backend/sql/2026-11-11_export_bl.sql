-- ============================================================================
-- Export Bill of Lading — one BL per booking, created from the booking
--   (Booking → "Bill Of Lading" button copies parties, ports, vessel, packages,
--    containers, description and marks into the BL; edit and CONFIRM it here)
--
-- Run ONCE (safe to re-run):
--   mysql -u root -p navami_new < 2026-11-11_export_bl.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS exp_bls (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  blNo               VARCHAR(100) NULL,
  blType             VARCHAR(20)  NULL DEFAULT 'HOUSE',          -- HOUSE | MASTER | SEAWAY | EXPRESS
  blStatus           VARCHAR(20)  NOT NULL DEFAULT 'DRAFT_BL',   -- DRAFT_BL | CONFIRMED_BL
  blRef              VARCHAR(100) NULL,
  blIssuer           VARCHAR(255) NULL,

  -- link to the booking (one live BL per booking)
  bookingId          INT NULL,
  bookingNo          VARCHAR(255) NULL,
  bookingRef         VARCHAR(255) NULL,
  bookingDate        DATE NULL,
  shipmentType       VARCHAR(50)  NULL,

  -- routing
  placeOfReceipt     VARCHAR(255) NULL,
  portOfLoading      VARCHAR(255) NULL,
  portOfDischarge    VARCHAR(255) NULL,
  placeOfDelivery    VARCHAR(255) NULL,
  finalDestination   VARCHAR(255) NULL,

  -- party names (full party details are in `parties`)
  shipper            VARCHAR(255) NULL,
  consignee          VARCHAR(255) NULL,
  notifyParty        VARCHAR(255) NULL,

  -- vessel / cargo
  vessel             VARCHAR(255) NULL,
  voyageNo           VARCHAR(100) NULL,
  noOfPackages       VARCHAR(50)  NULL,
  packageType        VARCHAR(100) NULL,
  grossWt            VARCHAR(50)  NULL,
  netWt              VARCHAR(50)  NULL,
  volumeCbm          VARCHAR(50)  NULL,
  containerNos       TEXT NULL,
  noOfContainer      VARCHAR(100) NULL,
  dateOfIssue        DATE NULL,
  placeOfIssue       VARCHAR(100) NULL,

  -- text blocks printed on the BL
  description        TEXT NULL,
  containerInfo      TEXT NULL,
  marksAndNos        TEXT NULL,
  shipmentTerm       TEXT NULL,

  parties            JSON NULL,     -- { shipper|consignee|forwarder|overseasAgent|notify1|notify2: {companyId,name,printName,branch,address} }
  containers         JSON NULL,     -- [{ contNo, contType, linerSealNo, customSealNo, otSealNo, docNoOfPkgs, docGrossWt, docNetWt, docVolume }]
  otherCharges       JSON NULL,     -- [{ chargeDesc, amount }]
  details            JSON NULL,     -- every other BL field (freight, seals, originals, invoice / SB, annexure …)

  confirmedAt        DATETIME NULL,
  confirmedBy        VARCHAR(255) NULL,
  status             TINYINT DEFAULT 1,             -- 1 active | 2 deleted
  created_by_id      INT NULL,
  updated_by_id      INT NULL,
  createdAt          DATETIME NOT NULL,
  updatedAt          DATETIME NOT NULL,
  KEY idx_bl_booking (bookingId),
  KEY idx_bl_no (blNo),
  KEY idx_bl_status (blStatus)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
