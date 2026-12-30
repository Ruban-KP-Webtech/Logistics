// portModel.js — Ports / locations (UN/LOCODE), filled on demand from the FreightUtils API
//   and cached here, plus locations added by hand in Masters → Ports.

const PortModel = (sequelize, DataTypes) => {
    const Port = sequelize.define('port', {
        id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        locode:      { type: DataTypes.STRING(10),  allowNull: true },    // INMAA (unique when set)
        name:        { type: DataTypes.STRING,      allowNull: false },   // CHENNAI
        country:     { type: DataTypes.STRING(2),   allowNull: true },    // IN
        countryName: { type: DataTypes.STRING,      allowNull: true },    // INDIA
        subdivision: { type: DataTypes.STRING(10),  allowNull: true },    // TN
        functions:   { type: DataTypes.STRING,      allowNull: true },    // "port,rail,road"
        lat:         { type: DataTypes.DECIMAL(9, 5), allowNull: true },
        lon:         { type: DataTypes.DECIMAL(9, 5), allowNull: true },
        source:      { type: DataTypes.STRING(20),  defaultValue: 'UNLOCODE' },  // UNLOCODE | MANUAL
        usageCount:  { type: DataTypes.INTEGER,     defaultValue: 0 },    // picked this often → listed first
        // 1 = Active | 0 = Inactive | 2 = Deleted
        status:      { type: DataTypes.TINYINT,     defaultValue: 1 },
    }, { tableName: 'ports' });
    return Port;
};

module.exports = PortModel;
