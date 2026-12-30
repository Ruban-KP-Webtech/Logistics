// buyRate.model.js — Buy Rate Master (carrier/agent rate cards)

const BuyRateModel = (sequelize, DataTypes) => {
    const BuyRate = sequelize.define('buyRate', {

        id:                { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // ── Party ──
        companyType:       { type: DataTypes.STRING,  allowNull: true },   // CARRIER | AGENT | COLOADER | TRANSPORTER
        companyName:       { type: DataTypes.STRING,  allowNull: false },

        // ── Route ──
        portOfLoading:     { type: DataTypes.STRING,  allowNull: true },
        portOfDestination: { type: DataTypes.STRING,  allowNull: true },

        // ── Shipment classification ──
        shipmentType:      { type: DataTypes.STRING,  allowNull: true },   // EXP_SEA_FCL ...
        cargoType:         { type: DataTypes.STRING,  allowNull: true },
        containerType:     { type: DataTypes.STRING,  allowNull: true },   // 20FT, 40FT, 40HC, LCL ...

        // ── Validity ──
        validFrom:         { type: DataTypes.DATEONLY, allowNull: true },
        validTo:           { type: DataTypes.DATEONLY, allowNull: true },

        // ── Rate ──
        currency:          { type: DataTypes.STRING,  allowNull: true, defaultValue: 'USD' },
        // [{ chargeHead, basis, amount, remarks }]
        charges:           { type: DataTypes.JSON,    allowNull: true, defaultValue: [] },
        totalAmount:       { type: DataTypes.STRING,  allowNull: true },

        remarks:           { type: DataTypes.TEXT,    allowNull: true },

        // ── Audit ──
        created_by_id:     { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:     { type: DataTypes.INTEGER, allowNull: true },

        // 1 = Active | 0 = InActive | 2 = Deleted
        status:            { type: DataTypes.TINYINT, defaultValue: 1 },
    }, {
        tableName: 'buy_rates',
    });

    return BuyRate;
};

module.exports = BuyRateModel;
