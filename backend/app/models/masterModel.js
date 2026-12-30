// ═════════════════════════════ masterModel.js ════════════════════════════════
// One table for all dropdown options.
// type: LEAD_SOURCE | CARGO_TYPE | SERVICE_TYPE | TEMPLATE | FOLLOW_TYPE

const MasterModel = (sequelize, DataTypes) => {
    const Master = sequelize.define('master', {

        id:     { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        type:   { type: DataTypes.STRING,  allowNull: false },
        name:   { type: DataTypes.STRING,  allowNull: false },

        // 1 = Active | 0 = InActive | 2 = Deleted
        status: { type: DataTypes.TINYINT, defaultValue: 1 },

    }, {
        indexes: [{ unique: true, fields: ['type', 'name'] }],
    });

    return Master;
};

module.exports = MasterModel;

// models/index.js:
//   db.master = require("./masterModel")(sequelize, DataTypes);