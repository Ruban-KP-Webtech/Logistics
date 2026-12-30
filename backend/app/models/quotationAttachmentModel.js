"use strict";
module.exports = (sequelize, DataTypes) => {
  const QuotationAttachment = sequelize.define("quotationAttachment", {
    id:           { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    quotationId:  { type: DataTypes.INTEGER, allowNull: false },
    filename:     { type: DataTypes.STRING, allowNull: false },
    originalName: DataTypes.STRING,

    // 1 = active, 2 = deleted
    status: { type: DataTypes.INTEGER, defaultValue: 1 },
  }, {
    tableName: "quotation_attachments",
    timestamps: true,
  });

  return QuotationAttachment;
};