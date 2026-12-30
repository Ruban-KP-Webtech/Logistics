"use strict";

const { Sequelize, DataTypes } = require("sequelize");
const DB = require("../../config/db.config");

// ─── Database Connection ──────────────────────────────────────────────────────

const sequelize = new Sequelize(
    DB.config.database,
    DB.config.user,
    DB.config.password,
    {
        host:             DB.config.host,
        dialect:          DB.config.dialect,
        logging:          false,
        quoteIdentifiers: false,
        pool: {
            min:     DB.config.pool.min,
            max:     DB.config.pool.max,
            acquire: DB.config.pool.acquire,
            idle:    DB.config.pool.idle,
        },
    }
);

// ─── DB Object ────────────────────────────────────────────────────────────────

const db        = {};
db.Sequelize    = Sequelize;
db.sequelize    = sequelize;

// ─── Models ───────────────────────────────────────────────────────────────────


db.employee       = require("./employeeModel")(sequelize, DataTypes);


db.master         = require("./masterModel")(sequelize, DataTypes);
db.activityLog = require("./activityLogModel")(sequelize, DataTypes);


db.lead           = require("./leadModel")(sequelize, DataTypes);
db.leadFollowup   = require("./leadFollowupModel")(sequelize, DataTypes);
db.leadAttachment = require("./leadAttachmentModel")(sequelize, DataTypes);
db.leadFollowupReminder = require("./leadFollowupReminderModel")(sequelize, DataTypes);   // daily reminder log


db.enquiry           = require("./enquiryModel")(sequelize, DataTypes);
db.enquiryFollowup   = require("./enquiryFollowupModel")(sequelize, DataTypes);
db.enquiryAttachment = require("./enquiryAttachmentModel")(sequelize, DataTypes);



db.quotation           = require("./quotationModel")(sequelize, DataTypes);
db.quotationVersion    = require("./quotationVersionModel")(sequelize, DataTypes);
db.chargeType     = require("./chargeTypeModel")(sequelize, DataTypes);
db.quotationFollowup   = require("./quotationFollowupModel")(sequelize, DataTypes);
db.quotationAttachment = require("./quotationAttachmentModel")(sequelize, DataTypes);


db.buyRate = require("./buyRateModel")(sequelize, DataTypes);


db.expBooking    = require("./expBookingModel")(sequelize, DataTypes);
db.impBooking    = require("./impBookingModel")(sequelize, DataTypes);   // Import Booking
db.expChargeType = require("./expChargeTypeModel")(sequelize, DataTypes);
db.vessel        = require("./vesselModel")(sequelize, DataTypes);

db.expBill       = require("./expBillModel")(sequelize, DataTypes);
db.expBl         = require("./expBlModel")(sequelize, DataTypes);
db.expContract   = require("./expContractModel")(sequelize, DataTypes);
db.port          = require("./portModel")(sequelize, DataTypes);
db.customReport  = require("./customReportModel")(sequelize, DataTypes);   // Masters → Custom Report

const { CompanyModel, CompanyBranchModel } = require("./companyModel");
db.company       = CompanyModel(sequelize, DataTypes);
db.companyBranch = CompanyBranchModel(sequelize, DataTypes);




// ─── Relationships ────────────────────────────────────────────────────────────

// Models that track who created/updated them (EMPLOYEE only)
const auditableModels = [
  "lead", "leadFollowup", "leadAttachment",
  "enquiry", "enquiryFollowup", "enquiryAttachment",
  "quotation", "quotationVersion", "quotationFollowup", "quotationAttachment",
  "chargeType",  
  "buyRate", "expBooking", "impBooking", "expChargeType", "vessel", "company", "companyBranch", "expBill", "expBl", "expContract"
];



auditableModels.forEach((modelName) => {
    const model = db[modelName];

    model.belongsTo(db.employee, {
        foreignKey: "created_by_id",
        as:         "createdBy",
        constraints: false,
    });

    model.belongsTo(db.employee, {
        foreignKey: "updated_by_id",
        as:         "updatedBy",
        constraints: false,
    });
});


// Activity Log  <-->  Employeeeee

db.activityLog.belongsTo(db.employee, { foreignKey: 'employeeId', as: 'employee', constraints: false });


// Lead   <-->  Lead Followup

db.lead.hasMany(db.leadFollowup,   { foreignKey: 'leadId', as: 'followups' });
db.leadFollowup.belongsTo(db.lead, { foreignKey: 'leadId' });
 
// Lead   <-->  Lead Attachment

db.lead.hasMany(db.leadAttachment,   { foreignKey: 'leadId', as: 'leadAttachments' });
db.leadAttachment.belongsTo(db.lead, { foreignKey: 'leadId' });
 
// Enquiry   <-->  Enquiry Followup

db.enquiry.hasMany(db.enquiryFollowup,     { foreignKey: 'enquiryId', as: 'followups' });
db.enquiryFollowup.belongsTo(db.enquiry,   { foreignKey: 'enquiryId' });

// Enquiry   <-->  Enquiry Attachment

db.enquiry.hasMany(db.enquiryAttachment,   { foreignKey: 'enquiryId', as: 'enquiryAttachments' });
db.enquiryAttachment.belongsTo(db.enquiry, { foreignKey: 'enquiryId' });


// Quotation   <-->  Quotation Version

db.quotation.hasMany(db.quotationVersion,   { foreignKey: 'quotationId', as: 'versions' });
db.quotationVersion.belongsTo(db.quotation, { foreignKey: 'quotationId' });

// Quotation   <-->  Quotation Followup

db.quotation.hasMany(db.quotationFollowup,   { foreignKey: 'quotationId', as: 'followups' });
db.quotationFollowup.belongsTo(db.quotation, { foreignKey: 'quotationId' });

// Quotation   <-->  Quotation Attachment

db.quotation.hasMany(db.quotationAttachment,   { foreignKey: 'quotationId', as: 'quotationAttachments' });
db.quotationAttachment.belongsTo(db.quotation, { foreignKey: 'quotationId' });

// Quotation   <-->  Enquiry (source enquiry it was converted from)

db.quotation.belongsTo(db.enquiry, { foreignKey: 'enquiryId', as: 'sourceEnquiry', constraints: false });



 //   Exp Booking <-->  Quotation

db.expBooking.belongsTo(db.quotation, { foreignKey: 'quotationId', as: 'quotation', constraints: false });
db.impBooking.belongsTo(db.quotation, { foreignKey: 'quotationId', as: 'quotation', constraints: false });



// Company  <-->  Branches (one branch per city / GSTIN)

db.company.hasMany(db.companyBranch,   { foreignKey: "companyId", as: "branches", constraints: false });
db.companyBranch.belongsTo(db.company, { foreignKey: "companyId", constraints: false });


// ─── Sync ─────────────────────────────────────────────────────────────────────

sequelize
    .sync({ alter: false })
    .then(() => console.log("✅ All tables synced successfully."))
    .catch((err) => console.error("❌ DB sync error:", err.message));

module.exports = db;