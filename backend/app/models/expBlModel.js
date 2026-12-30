// expBlModel.js — Export Bill of Lading (one per booking, created from the booking)

const ExpBlModel = (sequelize, DataTypes) => {
    // a fresh object per column — Sequelize mutates attribute definitions
    const S = () => ({ type: DataTypes.STRING, allowNull: true });
    const T = () => ({ type: DataTypes.TEXT, allowNull: true });
    const J = () => ({ type: DataTypes.JSON, allowNull: true });

    const ExpBl = sequelize.define('expBl', {
        id:               { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        blNo:             S(),
        blType:           { type: DataTypes.STRING, allowNull: true, defaultValue: 'HOUSE' },
        blStatus:         { type: DataTypes.STRING, allowNull: false, defaultValue: 'DRAFT_BL' },   // DRAFT_BL | CONFIRMED_BL
        blRef:            S(),
        blIssuer:         S(),

        bookingId:        { type: DataTypes.INTEGER, allowNull: true },
        bookingNo:        S(),
        bookingRef:       S(),
        bookingDate:      { type: DataTypes.DATEONLY, allowNull: true },
        shipmentType:     S(),

        placeOfReceipt:   S(),
        portOfLoading:    S(),
        portOfDischarge:  S(),
        placeOfDelivery:  S(),
        finalDestination: S(),

        shipper:          S(),
        consignee:        S(),
        notifyParty:      S(),

        vessel:           S(),
        voyageNo:         S(),
        noOfPackages:     S(),
        packageType:      S(),
        grossWt:          S(),
        netWt:            S(),
        volumeCbm:        S(),
        containerNos:     T(),
        noOfContainer:    S(),
        dateOfIssue:      { type: DataTypes.DATEONLY, allowNull: true },
        placeOfIssue:     S(),

        description:      T(),
        containerInfo:    T(),
        marksAndNos:      T(),
        shipmentTerm:     T(),

        parties:          J(),
        containers:       J(),
        otherCharges:     J(),
        details:          J(),

        confirmedAt:      { type: DataTypes.DATE, allowNull: true },
        confirmedBy:      S(),

        created_by_id:    { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:    { type: DataTypes.INTEGER, allowNull: true },
        // 1 = active | 2 = deleted
        status:           { type: DataTypes.TINYINT, defaultValue: 1 },
    }, {
        tableName: 'exp_bls',
    });

    return ExpBl;
};

module.exports = ExpBlModel;
