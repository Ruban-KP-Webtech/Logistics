-- ============================================================================
-- Navami — 15 dummy companies for the Company Master (all company types)
-- Run AFTER 2026-10-27_company_master.sql. Safe to re-run: a company that
-- already exists (same name) is skipped.
--   mysql -u root -p navami_new < 2026-10-27_company_demo_data.sql
--
-- Names match the 5 demo export bookings, so those bookings link to these.
-- To remove them later:
--   DELETE FROM companies WHERE remarks = '[DEMO]';   (branches go with them)
-- ============================================================================

SET @emp := (SELECT id FROM employees WHERE is_admin = 1 ORDER BY id LIMIT 1);

-- SRI RAMA TEXTILES PVT LTD  ·  SHIPPER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'SRI RAMA TEXTILES PVT LTD', 'SRT', '["SHIPPER"]', 'AAKCS4471P', 'www.sriramatex.in', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'SRI RAMA TEXTILES PVT LTD' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'SRI RAMA TEXTILES PVT LTD' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'TIRUPUR', 'TAMIL NADU', 'INDIA', '641603', '14 KUMAR NAGAR, AVINASHI ROAD', '33AAKCS4471P1Z2', 'RAVI KUMAR', '9840011111', 'exports@sriramatex.in', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'TIRUPUR');
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'COIMBATORE', 'TAMIL NADU', 'INDIA', '641018', '52 RACE COURSE ROAD', '33AAKCS4471P2Z1', 'LATHA', '9840011112', 'cbe@sriramatex.in', 0, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'COIMBATORE');

-- KAVERI ENGINEERING WORKS  ·  SHIPPER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'KAVERI ENGINEERING WORKS', 'KEW', '["SHIPPER"]', 'AAFFK2210C', NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'KAVERI ENGINEERING WORKS' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'KAVERI ENGINEERING WORKS' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'CHENNAI', 'TAMIL NADU', 'INDIA', '600098', 'B-12 SIDCO INDUSTRIAL ESTATE, AMBATTUR', '33AAFFK2210C1Z8', 'S. MURALI', '9884022222', 'murali@kaverieng.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'CHENNAI');

-- MEDIPHARM LABS PVT LTD  ·  SHIPPER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'MEDIPHARM LABS PVT LTD', 'MPL', '["SHIPPER"]', 'AAGCM8890K', 'www.medipharmlabs.com', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'MEDIPHARM LABS PVT LTD' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'MEDIPHARM LABS PVT LTD' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'SRIPERUMBUDUR', 'TAMIL NADU', 'INDIA', '602105', 'PLOT 7, SIPCOT INDUSTRIAL PARK', '33AAGCM8890K1Z3', 'DR. PRIYA', '9445033333', 'logistics@medipharmlabs.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'SRIPERUMBUDUR');
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'HYDERABAD', 'TELANGANA', 'INDIA', '500032', 'GENOME VALLEY, SHAMEERPET', '36AAGCM8890K1ZY', 'ANIL REDDY', '9000033334', 'hyd@medipharmlabs.com', 0, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'HYDERABAD');

-- DELTA AGRO EXPORTS  ·  SHIPPER, NOTIFY_PARTY
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'DELTA AGRO EXPORTS', 'DAE', '["SHIPPER", "NOTIFY_PARTY"]', 'AAHFD5521M', NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'DELTA AGRO EXPORTS' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'DELTA AGRO EXPORTS' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'THOOTHUKUDI', 'TAMIL NADU', 'INDIA', '628008', '21 MILLERPURAM MAIN ROAD', '33AAHFD5521M1Z9', 'JOSEPH', '9443044444', 'delta@deltaagro.in', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'THOOTHUKUDI');

-- BRITANNIA HOME FABRICS LTD  ·  CONSIGNEE, NOTIFY_PARTY
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'BRITANNIA HOME FABRICS LTD', 'BHF', '["CONSIGNEE", "NOTIFY_PARTY"]', NULL, 'www.britanniahome.co.uk', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'BRITANNIA HOME FABRICS LTD' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'BRITANNIA HOME FABRICS LTD' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'LONDON', 'ENGLAND', 'UNITED KINGDOM', 'E16 2QU', 'UNIT 4, THAMES GATEWAY PARK', NULL, 'JAMES COLE', '+44 20 7946 0123', 'imports@britanniahome.co.uk', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'LONDON');

-- AL NOOR TRADING LLC  ·  CONSIGNEE
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'AL NOOR TRADING LLC', 'ANT', '["CONSIGNEE"]', NULL, NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'AL NOOR TRADING LLC' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'AL NOOR TRADING LLC' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'DUBAI', 'DUBAI', 'UAE', NULL, 'WAREHOUSE 18, AL QUOZ INDUSTRIAL 3', NULL, 'FAISAL AHMED', '+971 4 555 0199', 'faisal@alnoortrading.ae', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'DUBAI');

-- APOTHEKA GMBH  ·  CONSIGNEE
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'APOTHEKA GMBH', 'APO', '["CONSIGNEE"]', NULL, 'www.apotheka.de', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'APOTHEKA GMBH' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'APOTHEKA GMBH' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'FRANKFURT', 'HESSE', 'GERMANY', '60549', 'CARGO CITY SUED, GEB. 560', NULL, 'KLAUS WEBER', '+49 69 1234 5600', 'import@apotheka.de', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'FRANKFURT');

-- BENGAL FOODS LTD  ·  CONSIGNEE
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'BENGAL FOODS LTD', 'BFL', '["CONSIGNEE"]', NULL, NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'BENGAL FOODS LTD' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'BENGAL FOODS LTD' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'CHITTAGONG', 'CHATTOGRAM', 'BANGLADESH', '4100', 'AGRABAD COMMERCIAL AREA', NULL, 'RAHIM UDDIN', '+880 31 712345', 'rahim@bengalfoods.com.bd', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'CHITTAGONG');

-- MAERSK LINE  ·  LINER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'MAERSK LINE', 'MSK', '["LINER"]', 'AAACM1234Q', 'www.maersk.com', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'MAERSK LINE' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'MAERSK LINE' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'TUTICORIN', 'TAMIL NADU', 'INDIA', '628001', 'VOC PORT ROAD, HARBOUR ESTATE', '33AAACM1234Q1ZB', 'BOOKING DESK', '0461-2350000', 'in.tut.booking@maersk.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'TUTICORIN');
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'CHENNAI', 'TAMIL NADU', 'INDIA', '600001', 'RAJAJI SALAI, PARRYS', '33AAACM1234Q2ZA', 'BOOKING DESK', '044-25220000', 'in.maa.booking@maersk.com', 0, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'CHENNAI');

-- ECU WORLDWIDE INDIA PVT LTD  ·  COLOADER, LINER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'ECU WORLDWIDE INDIA PVT LTD', 'ECU', '["COLOADER", "LINER"]', 'AABCE6789R', 'www.ecuworldwide.com', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'ECU WORLDWIDE INDIA PVT LTD' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'ECU WORLDWIDE INDIA PVT LTD' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'CHENNAI', 'TAMIL NADU', 'INDIA', '600017', 'T. NAGAR, G N CHETTY ROAD', '33AABCE6789R1Z4', 'LCL DESK', '044-28150000', 'maa.lcl@ecuworldwide.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'CHENNAI');

-- JMVD TEMPO SERVICE  ·  TRANSPORTER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'JMVD TEMPO SERVICE', 'JMVD', '["TRANSPORTER"]', 'AQRPJ4521D', NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'JMVD TEMPO SERVICE' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'JMVD TEMPO SERVICE' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'TUTICORIN', 'TAMIL NADU', 'INDIA', '628003', '12 BEACH ROAD', '33AQRPJ4521D1Z6', 'MANI', '9842055555', 'jmvdtempo@gmail.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'TUTICORIN');
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'TIRUPUR', 'TAMIL NADU', 'INDIA', '641604', 'PN ROAD, NEAR BUS STAND', '33AQRPJ4521D2Z5', 'SELVAM', '9842055556', NULL, 0, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'TIRUPUR');

-- SICAL CFS TUTICORIN  ·  CFS
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'SICAL CFS TUTICORIN', 'SICAL', '["CFS"]', 'AAACS9911L', NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'SICAL CFS TUTICORIN' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'SICAL CFS TUTICORIN' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'TUTICORIN', 'TAMIL NADU', 'INDIA', '628004', 'HARBOUR ESTATE, NEW PORT', '33AAACS9911L1Z1', 'CFS DESK', '0461-2352200', 'cfs.tut@sical.in', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'TUTICORIN');

-- CONCOR CFS CHENNAI  ·  CFS
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'CONCOR CFS CHENNAI', 'CONCOR', '["CFS"]', 'AAACC1205A', 'www.concorindia.co.in', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'CONCOR CFS CHENNAI' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'CONCOR CFS CHENNAI' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'CHENNAI', 'TAMIL NADU', 'INDIA', '600081', 'TONDIARPET', '33AAACC1205A1ZQ', 'CFS DESK', '044-25910000', 'cfs.maa@concorindia.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'CHENNAI');

-- GLOBAL LINK UK LTD  ·  OVERSEAS_AGENT, FORWARDER
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'GLOBAL LINK UK LTD', 'GLUK', '["OVERSEAS_AGENT", "FORWARDER"]', NULL, 'www.globallinkuk.com', '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'GLOBAL LINK UK LTD' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'GLOBAL LINK UK LTD' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'FELIXSTOWE', 'SUFFOLK', 'UNITED KINGDOM', 'IP11 3SY', 'DOCK ROAD', NULL, 'SARAH HUGHES', '+44 1394 600700', 'ops@globallinkuk.com', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'FELIXSTOWE');

-- SWIFT CUSTOMS SOLUTIONS  ·  CHA
INSERT INTO companies (companyName, companyCode, companyTypes, panNo, website, remarks, isActive, created_by_id, status, createdAt, updatedAt)
SELECT 'SWIFT CUSTOMS SOLUTIONS', 'SCS', '["CHA"]', 'AAJFS3344H', NULL, '[DEMO]', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM companies WHERE companyName = 'SWIFT CUSTOMS SOLUTIONS' AND status <> 2);
SET @cid := (SELECT id FROM companies WHERE companyName = 'SWIFT CUSTOMS SOLUTIONS' AND status <> 2 ORDER BY id DESC LIMIT 1);
INSERT INTO company_branches (companyId, city, state, country, pincode, address, gstin, contactPerson, phone, email, isDefault, created_by_id, status, createdAt, updatedAt)
SELECT @cid, 'CHENNAI', 'TAMIL NADU', 'INDIA', '600001', 'ARMENIAN STREET, CUSTOMS HOUSE AREA', '33AAJFS3344H1Z7', 'KARTHIK', '9789066666', 'docs@swiftcustoms.in', 1, @emp, 1, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM company_branches WHERE companyId = @cid AND city = 'CHENNAI');

SELECT c.id, c.companyName, c.companyTypes, GROUP_CONCAT(b.city ORDER BY b.isDefault DESC, b.city SEPARATOR ', ') AS branches
FROM companies c LEFT JOIN company_branches b ON b.companyId = c.id AND b.status = 1
WHERE c.remarks = '[DEMO]' GROUP BY c.id ORDER BY c.id;
