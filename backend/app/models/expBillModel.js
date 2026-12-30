// expBillModel.js — Export and Import bills (SELLING tax invoices + PURCHASE bills); bookingModule says which
// Table: backend/sql/2026-10-27_export_billing.sql

const ExpBillModel = (sequelize, DataTypes) => {
    const S = (n) => ({ type: n ? DataTypes.STRING(n) : DataTypes.STRING, allowNull: true });
    const T = () => ({ type: DataTypes.TEXT, allowNull: true });
    const D = () => ({ type: DataTypes.DATEONLY, allowNull: true });
    const M = () => ({ type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 });
    const B = () => ({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });

    return sequelize.define('expBill', {
        id:                { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        billKind:          { type: DataTypes.STRING(10), allowNull: false },          // SELLING | PURCHASE
        party:             { type: DataTypes.STRING(5), allowNull: false, defaultValue: 'FFR' },
        billType:          S(50),
        billStatus:        { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'DRAFT_BILL' },
        prefix:            S(10),
        billNo:            { type: DataTypes.STRING(50), allowNull: true, unique: true },
        billSeq:           { type: DataTypes.INTEGER, allowNull: true },
        financialYear:     S(4),
        billDate:          D(),

        bookingModule:     { type: DataTypes.STRING(5), allowNull: false, defaultValue: 'EXP' },   // EXP = exp_bookings | IMP = imp_bookings
        bookingId:         { type: DataTypes.INTEGER, allowNull: true },
        bookingNo:         S(),
        bookingRef:        S(),
        bookingDate:       D(),
        shipmentType:      S(50),

        billFromName:      S(),
        billFromAddress:   T(),
        billFromGstin:     S(15),
        billToCompanyId:   { type: DataTypes.INTEGER, allowNull: true },
        billToName:        S(),
        billToBranch:      S(100),
        billToAddress:     T(),
        billToGstin:       S(15),
        billToState:       S(100),
        deliveryToName:    S(),
        deliveryToBranch:  S(100),
        deliveryToAddress: T(),
        vendorInvoiceNo:   S(100),
        vendorInvoiceDate: D(),

        mblNo:             S(),
        hblNo:             S(),
        sbNo:              S(1000),
        beNo:              S(1000),                                                     // import: bill of entry numbers
        invoiceNo:         S(1000),
        containerNos:      T(),
        noOfContainer:     S(),
        noOfPackages:      S(),
        vessel:            S(),
        voyageNo:          S(),
        placeOfSupply:     S(100),
        description:       T(),

        items:             { type: DataTypes.JSON, allowNull: true },
        netAmount:         M(),
        gstAmount:         M(),
        totalAmount:       M(),
        roundingMode:      { type: DataTypes.STRING(20), allowNull: true, defaultValue: 'NONE' },
        amountInWords:     S(500),
        taxExemption:      B(),
        rcm:               B(),
        isSez:             B(),
        estimateTdsPer:    { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
        estimateTdsAmount: M(),
        creditPeriod:      { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        foreignCurr1:      S(10),
        foreignAmount1:    { type: DataTypes.DECIMAL(14, 2), allowNull: true },
        foreignCurr2:      S(10),
        foreignAmount2:    { type: DataTypes.DECIMAL(14, 2), allowNull: true },
        remarks:           T(),
        details:           { type: DataTypes.JSON, allowNull: true },

        cancelReason:      T(),
        finalizedAt:       { type: DataTypes.DATE, allowNull: true },
        printedAt:         { type: DataTypes.DATE, allowNull: true },
        created_by_id:     { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:     { type: DataTypes.INTEGER, allowNull: true },
        status:            { type: DataTypes.TINYINT, defaultValue: 1 },              // 1 active | 2 deleted
    }, {
        tableName: 'exp_bills',
    });
};

module.exports = ExpBillModel;
