"use strict";
module.exports = (sequelize, DataTypes) => {
  const QuotationVersion = sequelize.define("quotationVersion", {
    id:           { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    quotationId:  { type: DataTypes.INTEGER, allowNull: false },
    versionNo:    DataTypes.STRING,
    versionDate:  DataTypes.DATEONLY,
    validityDays: DataTypes.STRING,          // ← new
    validityDate: DataTypes.DATEONLY,
    versionStatus:{ type: DataTypes.STRING, defaultValue: "DRAFT" },
    remark:       DataTypes.TEXT,
    approvedBy:   DataTypes.STRING,

    charges:      { type: DataTypes.JSON, allowNull: true, defaultValue: [] },

    netTotal:      { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    gstTotal:      { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    grossTotal:    { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    roundingMode:  { type: DataTypes.STRING, defaultValue: "NONE" },  // ← was BOOLEAN
    amountInWords: { type: DataTypes.TEXT, allowNull: true },
    printFormat:   { type: DataTypes.STRING, allowNull: true },
    createdByName: { type: DataTypes.STRING, allowNull: true },       // ← was createdBy (name-collision safe)

    status: { type: DataTypes.INTEGER, defaultValue: 1 },
  }, {
    tableName: "quotation_versions",
    timestamps: true,
  });

  return QuotationVersion;
};