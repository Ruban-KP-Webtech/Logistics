// customReportModel.js — Masters → Custom Report: saved report set-ups (admins)
//   config = { columns, filters, dateField, dateFrom, dateTo, groupBy, sumKeys, sortKey, sortDir }
//   Table: backend/sql/2026-12-15_custom_reports.sql (also created by sync on start)

const CustomReportModel = (sequelize, DataTypes) => {
    return sequelize.define('customReport', {
        id:            { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        name:          { type: DataTypes.STRING(150), allowNull: false },
        source:        { type: DataTypes.STRING(40),  allowNull: false },
        config:        { type: DataTypes.TEXT('long'), allowNull: true },
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },
        status:        { type: DataTypes.TINYINT, defaultValue: 1 },   // 1 active · 2 deleted
    }, {
        tableName: 'custom_reports',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
    });
};

module.exports = CustomReportModel;
