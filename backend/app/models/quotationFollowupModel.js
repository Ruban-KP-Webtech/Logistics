"use strict";
module.exports = (sequelize, DataTypes) => {
  const QuotationFollowup = sequelize.define("quotationFollowup", {
    id:               { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    quotationId:      { type: DataTypes.INTEGER, allowNull: false },
    followType:       { type: DataTypes.STRING, allowNull: false },
    contactPerson:    { type: DataTypes.STRING, allowNull: false },
    visitDate:        { type: DataTypes.DATEONLY, allowNull: false },
    nextFollowupDate: DataTypes.DATEONLY,
    inTime:           DataTypes.TIME,
    outTime:          DataTypes.TIME,
    callActivity:     { type: DataTypes.TEXT, allowNull: false },
    nextAction:       DataTypes.TEXT,

    // 1 = active, 2 = deleted
    status: { type: DataTypes.INTEGER, defaultValue: 1 },
  }, {
    tableName: "quotation_followups",
    timestamps: true,
  });

  return QuotationFollowup;
};