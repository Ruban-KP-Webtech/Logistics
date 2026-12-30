// expContractModel.js — Export rate contracts (customer rates valid from … to …)
//   The quotation version's "GET RATES FROM CONTRACT" button reads the contracts
//   that are valid on the version date and copies their rate lines into the version.

const ExpContractModel = (sequelize, DataTypes) => {
    const Contract = sequelize.define('expContract', {

        id:              { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        contractNo:      { type: DataTypes.STRING,  allowNull: true },    // EXP-CON-00001
        contractName:    { type: DataTypes.STRING,  allowNull: true },

        company:         { type: DataTypes.STRING,  allowNull: true },    // customer; empty = any customer
        shipmentType:    { type: DataTypes.STRING,  allowNull: true },    // EXP_SEA_FCL …; empty = any
        originPort:      { type: DataTypes.STRING,  allowNull: true },    // empty = any
        destinationPort: { type: DataTypes.STRING,  allowNull: true },    // empty = any
        liner:           { type: DataTypes.STRING,  allowNull: true },

        validFrom:       { type: DataTypes.DATEONLY, allowNull: false },
        validTo:         { type: DataTypes.DATEONLY, allowNull: false },

        // [{ categoryType, chargeTypeId, chargeType, chargeDescription, unit, containerType,
        //    currency, buyingRate, sellingRate, gst, gstPer, remarks }]
        lines:           { type: DataTypes.JSON,    allowNull: true, defaultValue: [], field: 'rateLines' },   // LINES is a reserved word in MySQL
        remarks:         { type: DataTypes.TEXT,    allowNull: true },

        created_by_id:   { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:   { type: DataTypes.INTEGER, allowNull: true },

        // 1 = Active | 2 = Deleted
        status:          { type: DataTypes.TINYINT, defaultValue: 1 },
    }, {
        tableName: 'exp_contracts',
    });

    return Contract;
};

module.exports = ExpContractModel;
