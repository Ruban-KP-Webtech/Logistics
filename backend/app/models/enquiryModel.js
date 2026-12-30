// const EnquiryModel = (sequelize, DataTypes) => {
//     const Enquiry = sequelize.define('enquiry', {
 
//         id:                { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
 
//         // ── Company Details ──
//         customerType:      { type: DataTypes.STRING,  allowNull: true, defaultValue: 'EXISTING_COMPANY' },
//         company:           { type: DataTypes.STRING,  allowNull: false },
//         branch:            { type: DataTypes.STRING,  allowNull: true },
//         contactName:       { type: DataTypes.STRING,  allowNull: true },
//         designation:       { type: DataTypes.STRING,  allowNull: true },
//         phone:            { type: DataTypes.STRING,  allowNull: true },
//         landline:          { type: DataTypes.STRING,  allowNull: true },
//         email:             { type: DataTypes.STRING,  allowNull: true },
//         address:           { type: DataTypes.TEXT,    allowNull: true },
 
//         // ── Enquiry Details ──
//         enquiryNo:         { type: DataTypes.STRING,  allowNull: true },
//         enquiryDate:       { type: DataTypes.DATEONLY, allowNull: true },
//         responseCutoffDate:{ type: DataTypes.DATEONLY, allowNull: true },
//         applicableTo:     { type: DataTypes.JSON,  allowNull: true, defaultValue: []  },
//         enquiryProspect:   { type: DataTypes.STRING,  allowNull: true },   // HOT | WARM | COLD
//         salesContact:      { type: DataTypes.STRING,  allowNull: true },
//         quotationSent:     { type: DataTypes.STRING,  allowNull: true },   // YES | NO
//         template:          { type: DataTypes.STRING,  allowNull: true },
 
//         // ── Shipment Details ──
//         shipmentType:      { type: DataTypes.STRING,  allowNull: true },   // EXP_SEA_FCL ...
//         placeOfReceipt:    { type: DataTypes.STRING,  allowNull: true },
//         originPort:        { type: DataTypes.STRING,  allowNull: true },
//         destinationPort:   { type: DataTypes.STRING,  allowNull: true },
//         placeOfDelivery:   { type: DataTypes.STRING,  allowNull: true },
//         cargoType:         { type: DataTypes.STRING,  allowNull: true },
//         dgCargo:           { type: DataTypes.BOOLEAN, defaultValue: false },



//         noOfContainer:  { type: DataTypes.STRING, allowNull: true },
//         packageDetails: { type: DataTypes.STRING, allowNull: true },
//         containers:     { type: DataTypes.JSON, allowNull: true, defaultValue: [] },

//         // noOfContainers:      { type: DataTypes.STRING,  allowNull: true },


//         noOfPackages:      { type: DataTypes.STRING,  allowNull: true },
//         packageType:       { type: DataTypes.STRING,  allowNull: true },
//         shipmentTerm:      { type: DataTypes.STRING,  allowNull: true },
//         wtUnit:            { type: DataTypes.STRING,  allowNull: true, defaultValue: 'KGS' },
//         netWt:             { type: DataTypes.STRING,  allowNull: true },
//         grossWt:           { type: DataTypes.STRING,  allowNull: true },
//         chargeWt:          { type: DataTypes.STRING,  allowNull: true },
//         invoiceValue:      { type: DataTypes.STRING,  allowNull: true },
//         invoiceCurrency:   { type: DataTypes.STRING,  allowNull: true },
//         pickupLocation:    { type: DataTypes.TEXT,    allowNull: true },
//         deliveryLocation:  { type: DataTypes.TEXT,    allowNull: true },
//         description:       { type: DataTypes.TEXT,    allowNull: true },
//         remarks:           { type: DataTypes.TEXT,    allowNull: true },
 
//         // ── Media / Audit ──
//         businessCard:      { type: DataTypes.STRING(1255), allowNull: true },
//         created_by_id:     { type: DataTypes.INTEGER, allowNull: true },
//         updated_by_id:     { type: DataTypes.INTEGER, allowNull: true },
 
//         // 1 = Open | 0 = Closed | 2 = Deleted
//         status:            { type: DataTypes.TINYINT, defaultValue: 1 },
 
//         path: {
//             type: DataTypes.VIRTUAL,
//             get() { return `${process.env.URL}public/enquiry/`; }
//         }
//     });
 
//     return Enquiry;
// };
 
// module.exports = EnquiryModel;

// enquiry.model.js — Enquiry (Lead → Enquiry → Quotation pipeline)

const EnquiryModel = (sequelize, DataTypes) => {
    const Enquiry = sequelize.define('enquiry', {

        id:                 { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // ── Company Details ──
        customerType:       { type: DataTypes.STRING,  allowNull: true, defaultValue: 'EXISTING_COMPANY' },
        company:            { type: DataTypes.STRING,  allowNull: false },
        branch:             { type: DataTypes.STRING,  allowNull: true },
        contactName:        { type: DataTypes.STRING,  allowNull: true },
        designation:        { type: DataTypes.STRING,  allowNull: true },
        phone:              { type: DataTypes.STRING,  allowNull: true },   // E.164 from intl-tel-input
        landline:           { type: DataTypes.STRING,  allowNull: true },
        email:              { type: DataTypes.STRING,  allowNull: true },
        address:            { type: DataTypes.TEXT,    allowNull: true },

        // ── Enquiry Details ──
        enquiryNo:          { type: DataTypes.STRING,  allowNull: true },   // LOGISTICS-ENQ-00001
        enquiryDate:        { type: DataTypes.DATEONLY, allowNull: true },
        responseCutoffDate: { type: DataTypes.DATEONLY, allowNull: true },
        applicableTo:       { type: DataTypes.JSON,    allowNull: true, defaultValue: [] },  // multi-select agent types
        enquiryProspect:    { type: DataTypes.STRING,  allowNull: true },   // HOT | WARM | COLD
        salesContact:       { type: DataTypes.STRING,  allowNull: true },
        quotationSent:      { type: DataTypes.STRING,  allowNull: true },   // YES | NO
        template:           { type: DataTypes.STRING,  allowNull: true },

        // ── Shipment Details ──
        shipmentType:       { type: DataTypes.STRING,  allowNull: true },   // EXP_SEA_FCL ...
        placeOfReceipt:     { type: DataTypes.STRING,  allowNull: true },
        originPort:         { type: DataTypes.STRING,  allowNull: true },
        destinationPort:    { type: DataTypes.STRING,  allowNull: true },
        placeOfDelivery:    { type: DataTypes.STRING,  allowNull: true },

        // FCL-only fields
        noOfContainer:      { type: DataTypes.STRING,  allowNull: true },   // summary "1*20 GP, 2*40 HC"
        packageDetails:     { type: DataTypes.STRING,  allowNull: true },
        containers:         { type: DataTypes.JSON,    allowNull: true, defaultValue: [] },  // [{ noOfContainer, containerType }]

        cargoType:          { type: DataTypes.STRING,  allowNull: true },
        dgCargo:            { type: DataTypes.BOOLEAN, defaultValue: false },
        noOfPackages:       { type: DataTypes.STRING,  allowNull: true },
        packageType:        { type: DataTypes.STRING,  allowNull: true },
        shipmentTerm:       { type: DataTypes.STRING,  allowNull: true },
        wtUnit:             { type: DataTypes.STRING,  allowNull: true, defaultValue: 'KGS' },
        netWt:              { type: DataTypes.STRING,  allowNull: true },
        grossWt:            { type: DataTypes.STRING,  allowNull: true },
        volume:             { type: DataTypes.STRING,  allowNull: true },   // Volume (CBM)
        chargeWt:           { type: DataTypes.STRING,  allowNull: true },
        invoiceValue:       { type: DataTypes.STRING,  allowNull: true },
        invoiceCurrency:    { type: DataTypes.STRING,  allowNull: true },
        pickupLocation:     { type: DataTypes.TEXT,    allowNull: true },
        deliveryLocation:   { type: DataTypes.TEXT,    allowNull: true },
        description:        { type: DataTypes.TEXT,    allowNull: true },
        remarks:            { type: DataTypes.TEXT,    allowNull: true },

        // ── Media / Audit ──
        businessCard:       { type: DataTypes.STRING(1255), allowNull: true },
        created_by_id:      { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:      { type: DataTypes.INTEGER, allowNull: true },

        // 1 = Open | 0 = Closed | 2 = Deleted | 3 = Quote Converted
        status:             { type: DataTypes.TINYINT, defaultValue: 1 },

        path: {
            type: DataTypes.VIRTUAL,
            get() { return `${process.env.URL}public/enquiry/`; }
        }
    });

    return Enquiry;
};

module.exports = EnquiryModel;