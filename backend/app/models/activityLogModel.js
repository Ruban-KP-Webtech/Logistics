const ActivityLogModel = (sequelize, DataTypes) => {
    const ActivityLog = sequelize.define('activityLog', {

        id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // who
        employeeId:  { type: DataTypes.INTEGER, allowNull: true },

        // where: LEAD | LEAD_FOLLOWUP | LEAD_ATTACHMENT | MASTER | EMPLOYEE | BLOG | AUTH ...
        module:      { type: DataTypes.STRING,  allowNull: false },

        // what: LOGIN | VIEW | OPEN | SEARCH | CREATE | UPDATE | DELETE | UPLOAD | EXPORT ...
        action:      { type: DataTypes.STRING,  allowNull: false },

        // which record (null for list/search actions)
        recordId:    { type: DataTypes.INTEGER, allowNull: true },

        // human-readable summary: "Opened lead 'KP Webtech'", "Searched leads (companyName: KP)"
        description: { type: DataTypes.STRING(1000), allowNull: true },

        // raw context — filters used, changed fields, filenames, etc.
        meta:        { type: DataTypes.JSON,    allowNull: true },

        ip:          { type: DataTypes.STRING,  allowNull: true },

    }, {
        updatedAt: false,   // logs are immutable — only createdAt matters
        indexes: [
            { fields: ['module'] },
            { fields: ['action'] },
            { fields: ['employeeId'] },
            { fields: ['createdAt'] },
        ],
    });

    return ActivityLog;
};

module.exports = ActivityLogModel;

