// vesselModel.js — Vessel master (used by Export / Import bookings)

const VesselModel = (sequelize, DataTypes) => {
    const Vessel = sequelize.define('vessel', {

        id:            { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        vesselCode:    { type: DataTypes.STRING, allowNull: true },
        vesselName:    { type: DataTypes.STRING, allowNull: false },
        vesselImo:     { type: DataTypes.STRING, allowNull: true },
        liner:         { type: DataTypes.STRING, allowNull: true },
        description:   { type: DataTypes.TEXT,   allowNull: true },

        // ── Audit ──
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

        // 1 = Active | 0 = Inactive | 2 = Deleted
        status:        { type: DataTypes.TINYINT, defaultValue: 1 },
    }, {
        tableName: 'vessels',
    });

    return Vessel;
};

module.exports = VesselModel;
