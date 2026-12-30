"use strict";
module.exports = (sequelize, DataTypes) => {
  const ChargeType = sequelize.define("chargeType", {
    id:                    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

    mode:                  { type: DataTypes.STRING, allowNull: true },   // DIRECT EXPENSES ...
    chargeName:            { type: DataTypes.STRING, allowNull: false },
    chargeDescription:     { type: DataTypes.TEXT,   allowNull: true },
    chargeCode:            { type: DataTypes.STRING, allowNull: true },
    accountingName:        { type: DataTypes.STRING, allowNull: true },
    ledgerGroup:           { type: DataTypes.STRING, allowNull: true },   // UNDER (LEDGER GROUP)
    openingBalanceType:    { type: DataTypes.STRING, allowNull: true },   // Dr / Cr
    ledgerOpeningBalance:  { type: DataTypes.STRING, allowNull: true },
    ledgerBalanceDate:     { type: DataTypes.DATEONLY, allowNull: true },
    applicableTo:          { type: DataTypes.STRING, allowNull: true },   // ALL / EXPORT / IMPORT
    defaultRate:           { type: DataTypes.STRING, allowNull: true },
    currency:              { type: DataTypes.STRING, allowNull: true },
    sequenceNo:            { type: DataTypes.STRING, allowNull: true },
    isActive:              { type: DataTypes.STRING, allowNull: true, defaultValue: "ACTIVE" },
    gstApplicable:         { type: DataTypes.BOOLEAN, defaultValue: false },
    gstPercent:    { type: DataTypes.STRING,  allowNull: true },  
    shipmentType:          { type: DataTypes.STRING, allowNull: true },
    incotermsChargeGroup:  { type: DataTypes.STRING, allowNull: true },
    serviceTaxCategory:    { type: DataTypes.STRING, allowNull: true },
    payableBy:             { type: DataTypes.STRING, allowNull: true },   // S / B
    serviceAccountingCode: { type: DataTypes.STRING, allowNull: true },
    brokerage:             { type: DataTypes.STRING, allowNull: true },

    created_by_id: { type: DataTypes.INTEGER, allowNull: true },
    updated_by_id: { type: DataTypes.INTEGER, allowNull: true },

    // 1 = active | 2 = deleted
    status: { type: DataTypes.INTEGER, defaultValue: 1 },
  }, {
    tableName: "charge_types",
    timestamps: true,
  });

  return ChargeType;
};