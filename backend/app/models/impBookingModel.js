// impBookingModel.js — Import Booking (same layout as the Export Booking)
//   Shipping Bill tab → Bill of Entry tab (billOfEntries). Arrival notice, de-stuffing, DO … live in `details`.
//
// Main / searchable fields are real columns. Every other form field is kept in
// `details` (JSON) and each tab grid (invoices, containers, rates …) is its own
// JSON column. Table: backend/sql/2026-12-14_import_module.sql

const ImpBookingModel = (sequelize, DataTypes) => {
    // a fresh object per column — Sequelize mutates attribute definitions
    const S = () => ({ type: DataTypes.STRING, allowNull: true });
    const D = () => ({ type: DataTypes.DATEONLY, allowNull: true });
    const J = () => ({ type: DataTypes.JSON, allowNull: true });

    const ImpBooking = sequelize.define('impBooking', {

        id:                { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // link back to the quotation this booking came from (optional)
        quotationId:       { type: DataTypes.INTEGER, allowNull: true },

        // ── Identifiers ──
        bookingNo:         { type: DataTypes.STRING, allowNull: true, unique: true },
        bookingRef:        S(),
        bookingDate:       D(),
        indentNo:          S(),
        invoiceNo:         { type: DataTypes.STRING(1000), allowNull: true },   // comma list from Commercial Invoice tab
        sbNo:              { type: DataTypes.STRING(1000), allowNull: true },   // comma list (not used on import)
        beNo:              { type: DataTypes.STRING(1000), allowNull: true },   // comma list from Bill of Entry tab
        hblHawbNo:         S(),
        mblMawbNo:         S(),
        linerBkNo:         S(),
        linerBkgDate:      D(),
        companyType:       S(),
        shipmentType:      S(),                                                   // IMP_SEA_FCL ...
        template:          S(),
        bookingStatus:     { type: DataTypes.STRING(30), allowNull: true, defaultValue: 'DRAFT' },

        // ── Involved Parties ──
        shipper:           { type: DataTypes.STRING, allowNull: false },
        shipperBranch:     S(),
        shipperRef:        S(),
        consignee:         { type: DataTypes.STRING, allowNull: false },
        consigneeBranch:   S(),
        consigneeRef:      S(),
        forwarder:         S(),
        forwarderRef:      S(),
        liner:             S(),
        linerBranch:       S(),
        notifyParty:       S(),
        customHouseAgent:  S(),
        customHouseAgentRef: S(),
        transporter:       S(),
        transporterRef:    S(),
        overseasAgent:     S(),
        overseasAgentRef:  S(),
        containerFreightStation: S(),
        bookingParty:      S(),
        salesContact:      S(),
        customerCare:      S(),

        // ── Vessel / Voyage ──
        vesselName:        S(),
        voyageNo:          S(),
        vesselCutOffDate:  { type: DataTypes.STRING(25), allowNull: true },    // "2026-10-20T18:00"

        // ── Route ──
        placeOfReceipt:    S(),
        placeOfDelivery:   S(),
        originPort:        S(),
        destinationPort:   S(),
        preCarriageBy:     S(),

        // ── Shipment Details ──
        noOfPackages:      S(),
        packageType:       S(),
        cargoType:         S(),
        grossWt:           S(),
        netWt:             S(),
        wtUnit:            { type: DataTypes.STRING(20), allowNull: true, defaultValue: 'KGS' },
        volumeCbm:         S(),
        natureOfContract:  S(),                                                   // FOB / CIF ...
        cargoReceivedDate: D(),
        noOfContainer:     S(),
        commodity:         { type: DataTypes.TEXT, allowNull: true },
        remarks:           { type: DataTypes.TEXT, allowNull: true },
        ataDate:           D(),
        atdDate:           D(),

        // ── Cancel / CHA completed ──
        cancelReason:      { type: DataTypes.TEXT, allowNull: true },
        cancelledAt:       { type: DataTypes.DATE, allowNull: true },
        cancelledBy:       S(),
        chaCompleted:      { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        chaCompletedAt:    { type: DataTypes.DATE, allowNull: true },
        chaCompletedBy:    S(),

        // ── Everything else from the form ──
        details:           J(),

        // ── Tab grids ──
        invoices:              J(),
        shippingBills:         J(),   // not used on import
        billOfEntries:         J(),   // Bill of Entry tab
        containers:            J(),
        packageLines:          J(),
        transports:            J(),
        transShipments:        J(),
        internalDocs:          J(),
        customerDocs:          J(),
        chargeSets:            J(),   // { FFR: { SELLING, PURCHASE, PROVISIONAL }, CHA: {...} }
        purchaseBills:         J(),
        vouchers:              J(),
        invoiceMandatoryTypes: J(),

        // older flat rate columns (kept so existing rows still load)
        sellingCharges:    J(),
        purchaseCharges:   J(),

        // ── Audit ──
        created_by_id:     { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:     { type: DataTypes.INTEGER, allowNull: true },

        // 1 = Open | 0 = Closed | 2 = Deleted (recycle bin)
        status:            { type: DataTypes.TINYINT, defaultValue: 1 },
    }, {
        tableName: 'imp_bookings',
    });

    return ImpBooking;
};

module.exports = ImpBookingModel;
