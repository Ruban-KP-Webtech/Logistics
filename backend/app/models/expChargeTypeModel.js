// expChargeTypeModel.js — Export charge types (separate from the Quotation charge_types)

const ExpChargeTypeModel = (sequelize, DataTypes) => {
    // a fresh object per column — Sequelize mutates attribute definitions
    const S = () => ({ type: DataTypes.STRING, allowNull: true });

    const ExpChargeType = sequelize.define('expChargeType', {
        id:                    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        mode:                  S(),                                            // DIRECT INCOMES ...
        chargeName:            { type: DataTypes.STRING, allowNull: false },
        chargeDescription:     { type: DataTypes.TEXT, allowNull: true },
        chargeCode:            S(),
        accountingName:        S(),
        ledgerGroup:           S(),                                            // UNDER (LEDGER GROUP)
        openingBalanceType:    S(),                                            // Dr / Cr
        ledgerOpeningBalance:  S(),
        ledgerBalanceDate:     { type: DataTypes.DATEONLY, allowNull: true },
        applicableTo:          S(),                                            // ALL / EXPORT / IMPORT
        defaultRate:           S(),
        currency:              S(),
        sequenceNo:            S(),
        isActive:              { type: DataTypes.STRING, allowNull: true, defaultValue: 'ACTIVE' },
        gstApplicable:         { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        gstPercent:            S(),
        shipmentTypes:         { type: DataTypes.JSON, allowNull: true },    // ["EXP_SEA_FCL", ...]
        incotermsChargeGroup:  S(),
        serviceTaxCategory:    S(),
        payableBy:             S(),                                            // S / B
        serviceAccountingCode: S(),                                            // SAC
        tdsApplicable:         { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        purchaseBillType:      S(),
        expenseTowards:        S(),
        sellingBillType:       S(),
        buyrateCompanyType:    S(),

        created_by_id:         { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:         { type: DataTypes.INTEGER, allowNull: true },

        // 1 = active | 2 = deleted
        status:                { type: DataTypes.TINYINT, defaultValue: 1 },
    }, {
        tableName: 'exp_charge_types',
    });

    return ExpChargeType;
};

module.exports = ExpChargeTypeModel;
