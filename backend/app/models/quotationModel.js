"use strict";
module.exports = (sequelize, DataTypes) => {
  const Quotation = sequelize.define("quotation", {
    id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    enquiryId:   { type: DataTypes.INTEGER, allowNull: true },
    quotationNo: { type: DataTypes.STRING, allowNull: false, unique: true },

    // Customer
    customerType: { type: DataTypes.STRING, defaultValue: "EXISTING_COMPANY" },
    company:      { type: DataTypes.STRING, allowNull: false },
    branch:       DataTypes.STRING,
    contactName:  DataTypes.STRING,
    email:        DataTypes.STRING,
    designation:  DataTypes.STRING,
    mobile:       DataTypes.STRING,
    landline:     DataTypes.STRING,
    address:      DataTypes.TEXT,

    // Quotation details
    quotationDate:    DataTypes.DATEONLY,
    quotationRef:     DataTypes.STRING,
    quotationType:    { type: DataTypes.STRING, defaultValue: "NORMAL" },
    salesContact:     DataTypes.STRING,
    pricingExecutive: DataTypes.STRING,
    template:         DataTypes.STRING,

    // Shipment — common
    shipmentType:     DataTypes.STRING,
    placeOfReceipt:   DataTypes.STRING,
    originPort:       DataTypes.STRING,
    destinationPort:  DataTypes.STRING,
    placeOfDelivery:  DataTypes.STRING,
    noOfPackages:     DataTypes.STRING,
    packageType:      DataTypes.STRING,
    shipmentTerm:     DataTypes.STRING,
    cargoType:        DataTypes.STRING,
    dgCargo:          { type: DataTypes.BOOLEAN, defaultValue: false },
    wtUnit:           { type: DataTypes.STRING, defaultValue: "KGS" },
    netWt:            DataTypes.STRING,
    grossWt:          DataTypes.STRING,
    chargeWt:         DataTypes.STRING,
    overseasAgent:    DataTypes.STRING,
    partyRef:         DataTypes.STRING,
    additionalInfo1:  DataTypes.STRING,
    additionalInfo2:  DataTypes.STRING,
    invoiceValue:     DataTypes.STRING,
    invoiceCurrency:  DataTypes.STRING,
    pickupLocation:   DataTypes.TEXT,
    deliveryLocation: DataTypes.TEXT,
    description:      DataTypes.TEXT,
    remarks:          DataTypes.TEXT,
    termsConditions:  DataTypes.TEXT,

    // Schedule (all modes)
    cutOffDate:         DataTypes.DATEONLY,
    etd:                DataTypes.DATEONLY,
    eta:                DataTypes.DATEONLY,
    transitTime:        DataTypes.STRING,
    pickupDeliveryTerm: DataTypes.STRING,

    // FCL only
    noOfContainer:  DataTypes.STRING,
    stuffingType:   DataTypes.STRING,
    containers:     { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
    packageDetails: DataTypes.STRING,

    // AIR only
    volumetricWeight: DataTypes.STRING,
    stackable:        DataTypes.STRING,
    airLiner:         DataTypes.STRING,
    flight:           DataTypes.STRING,

    // SEA only
    volumeCbm: DataTypes.STRING,
    liner:     DataTypes.STRING,
    vessel:    DataTypes.STRING,
    voyageNo:  DataTypes.STRING,

    // multi-select agent types
    applicableTo: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },

    // 0 = closed, 1 = open, 2 = deleted
    status: { type: DataTypes.INTEGER, defaultValue: 1 },
  }, {
    tableName: "quotations",
    timestamps: true,
  });

  return Quotation;
};