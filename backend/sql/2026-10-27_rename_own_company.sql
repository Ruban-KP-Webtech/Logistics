-- ============================================================================
-- Rename our own company in rows already saved:
--   NAVAMI SHIPPING SERVICE PRIVATE LIMITED → LOGISTICS SHIPPING SERVICE PRIVATE LIMITED
-- Bookings (forwarder / CHA / bill parties) and export bills. Safe to re-run.
--   mysql -u root -p navami_new < 2026-10-27_rename_own_company.sql
-- ============================================================================
SET @old = 'NAVAMI SHIPPING SERVICE PRIVATE LIMITED';
SET @new = 'LOGISTICS SHIPPING SERVICE PRIVATE LIMITED';

UPDATE exp_bookings SET forwarder        = @new WHERE forwarder        = @old;
UPDATE exp_bookings SET customHouseAgent = @new WHERE customHouseAgent = @old;
UPDATE exp_bookings SET bookingParty     = @new WHERE bookingParty     = @old;
UPDATE exp_bookings SET shippingBills    = REPLACE(shippingBills, @old, @new) WHERE shippingBills LIKE CONCAT('%', @old, '%');

UPDATE exp_bills SET billFromName = @new,
       billFromAddress = 'NO 12, HARBOUR VIEW ROAD, AMBATTUR INDUSTRIAL ESTATE, CHENNAI 600058, TAMIL NADU'
WHERE billFromName = @old;
UPDATE exp_bills SET billToName = @new,
       billToAddress = 'NO 12, HARBOUR VIEW ROAD, AMBATTUR INDUSTRIAL ESTATE, CHENNAI 600058, TAMIL NADU'
WHERE billToName = @old;

SELECT 'bookings still on old name' AS chk, COUNT(*) AS n FROM exp_bookings WHERE forwarder = @old OR customHouseAgent = @old
UNION ALL SELECT 'bills still on old name', COUNT(*) FROM exp_bills WHERE billFromName = @old OR billToName = @old;
