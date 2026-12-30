const express = require('express');
const router = express.Router();
const employee = require('../app/controllers/employee.controller')
const lead = require("../app/controllers/lead.controller");
const master = require("../app/controllers/master.controller");
const log = require("../app/controllers/activityLog.controller");
const enquiry = require("../app/controllers/enquiry.controller");
const quotation = require("../app/controllers/quotation.controller");
const buyrate = require("../app/controllers/buyRate.controller");
const recycle = require("../app/controllers/recycleBin.controller");
const expbooking = require("../app/controllers/expBooking.controller");
const impbooking = require("../app/controllers/impBooking.controller");
const common = require('../app/controllers/common.controller')
const expChargeType = require("../app/controllers/expChargeType.controller");
const vessel = require("../app/controllers/vessel.controller");
const company = require("../app/controllers/company.controller");
const expbill = require("../app/controllers/expBill.controller");
const expbl   = require("../app/controllers/expBl.controller");
const expContract = require("../app/controllers/expContract.controller");
const port = require("../app/controllers/port.controller");


// masters 

router.post("/master/getMasters",   master.getMasters);
router.post("/master/addMaster",    master.addMaster);
router.post("/master/deleteMaster", master.deleteMaster);
router.post("/master/listOptions",  master.listOptions);    // Masters → Dropdown Options
router.post("/master/updateMaster", master.updateMaster);

// Logs 

router.post("/log/getLogs", log.getLogs);
router.post("/log/view", log.logView);          // History tabs: who opened / previewed / printed a record

// employees 

router.post('/employee/list', employee.listEmployees); 
router.post('/employee/create', employee.createEmployee); 
router.post('/employee/update', employee.updateEmployee); 
router.delete('/employee/delete/:id', employee.deleteEmployee); 




// Leads — routes match the Angular ApiService calls exactly

router.post("/lead/getLeads",           lead.getLeads);
router.post("/lead/runFollowupReminders", lead.runFollowupReminders);   // admin: send today's follow-up reminders now
router.post("/lead/create",             lead.createLead);
router.post("/lead/update",             lead.updateLead);
router.post("/lead/bulkUpdate",         lead.bulkUpdateLeads);
router.post("/lead/uploadBusinessCard", lead.uploadLeadBusinessCard);
 
// Follow-ups (Progress Updates)
router.post("/lead/getUpdates",         lead.getUpdates);
router.post("/lead/addFollowUp",        lead.addFollowUp);
router.post("/lead/updateFollowUp",     lead.updateFollowUp);
 
// Attachments
router.post("/lead/getAttachments",     lead.getAttachments);
router.post("/lead/uploadAttachment",   lead.uploadAttachment);
router.post("/lead/deleteAttachment",   lead.deleteAttachment);

// convert  lead to enquiry

router.post("/lead/convertToEnquiry", lead.convertToEnquiry);




// Enquiries
router.post("/enquiry/getEnquiries",       enquiry.getEnquiries);
router.post("/enquiry/create",             enquiry.createEnquiry);
router.post("/enquiry/update",             enquiry.updateEnquiry);
router.post("/enquiry/bulkUpdate",         enquiry.bulkUpdateEnquiries);
router.post("/enquiry/uploadBusinessCard", enquiry.uploadEnquiryBusinessCard);
 
// Enquiries Follow-ups (Progress Updates)
router.post("/enquiry/getUpdates",         enquiry.getUpdates);
router.post("/enquiry/addFollowUp",        enquiry.addFollowUp);
router.post("/enquiry/updateFollowUp",     enquiry.updateFollowUp);
 
// Enquiries Attachments
router.post("/enquiry/getAttachments",     enquiry.getAttachments);
router.post("/enquiry/uploadAttachment",   enquiry.uploadAttachment);
router.post("/enquiry/deleteAttachment",   enquiry.deleteAttachment);

// get lead in enq 
router.post("/get-lead", enquiry.getLead);



// convert  Enquiry to Quotation

router.post("/quotation/convertFromEnquiry", quotation.convertFromEnquiry);



// Quotations
router.post("/quotation/getQuotations",      quotation.getQuotations);
router.post("/quotation/create",             quotation.createQuotation);
router.post("/quotation/update",             quotation.updateQuotation);
router.post("/quotation/bulkUpdate",         quotation.bulkUpdateQuotations);
 
// Quotations Versions
router.post("/quotation/getVersions",        quotation.getVersions);
router.post("/quotation/addVersion",         quotation.addVersion);
router.post("/quotation/updateVersion",      quotation.updateVersion);
 
// Quotations Follow-ups (Progress Updates)
router.post("/quotation/getUpdates",         quotation.getUpdates);
router.post("/quotation/addFollowUp",        quotation.addFollowUp);
router.post("/quotation/updateFollowUp",     quotation.updateFollowUp);
 
// Quotations Attachments
router.post("/quotation/getAttachments",     quotation.getAttachments);
router.post("/quotation/uploadAttachment",   quotation.uploadAttachment);
router.post("/quotation/deleteAttachment",   quotation.deleteAttachment);



router.post("/get-enquiry", quotation.getEnquiry);



// charge type in quotation 

router.post("/chargeType/getChargeTypes", common.getChargeTypes);
router.post("/chargeType/create",         common.createChargeType);
router.post("/chargeType/update",         common.updateChargeType);



// Buy Rate Master 


router.post("/buyrate/getBuyRates", buyrate.getBuyRates);
router.post("/buyrate/create",      buyrate.createBuyRate);
router.post("/buyrate/update",      buyrate.updateBuyRate);
router.post("/buyrate/bulkUpdate",  buyrate.bulkUpdateBuyRates);





 //  Exp Booking 

router.post("/expBooking/getBookings",           expbooking.getBookings);
router.post("/expBooking/getBooking",            expbooking.getBooking);
router.post("/expBooking/getHistory",            expbooking.getHistory);
router.post("/expBooking/uploadFile",            expbooking.uploadFile);
router.post("/expBooking/create",                expbooking.createBooking);
router.post("/expBooking/update",                expbooking.updateBooking);
router.post("/expBooking/bulkUpdate",            expbooking.bulkUpdateBookings);
router.post("/expBooking/getRatesFromQuotation", expbooking.getRatesFromQuotation);
router.post("/expBooking/getAirwayBills",       expbooking.getAirwayBills);     // Export → Airway Bill
router.post("/expBooking/updateAirwayBill",     expbooking.updateAirwayBill);

// Import Booking (same as export; Bill of Entry tab instead of Shipping Bill). Bills use expBill/* with bookingModule "IMP".
router.post("/impBooking/getBookings",           impbooking.getBookings);
router.post("/impBooking/getBooking",            impbooking.getBooking);
router.post("/impBooking/getHistory",            impbooking.getHistory);
router.post("/impBooking/uploadFile",            impbooking.uploadFile);
router.post("/impBooking/create",                impbooking.createBooking);
router.post("/impBooking/update",                impbooking.updateBooking);
router.post("/impBooking/bulkUpdate",            impbooking.bulkUpdateBookings);
router.post("/impBooking/getRatesFromQuotation", impbooking.getRatesFromQuotation);
router.post("/impBooking/getBillOfEntries",      impbooking.getBillOfEntries);


//  Export charge types (separate from the quotation charge types)

router.post("/expChargeType/getChargeTypes", expChargeType.getChargeTypes);
router.post("/expChargeType/create",         expChargeType.createChargeType);
router.post("/expChargeType/update",         expChargeType.updateChargeType);
router.post("/expChargeType/delete",         expChargeType.deleteChargeType);


//  Vessel master

router.post("/vessel/getVessels", vessel.getVessels);
router.post("/vessel/create",     vessel.createVessel);
router.post("/vessel/update",     vessel.updateVessel);
router.post("/vessel/delete",     vessel.deleteVessel);

// export contracts (rates valid from … to …)
router.post("/expContract/getContracts", expContract.getContracts);
router.post("/expContract/create",       expContract.createContract);
router.post("/expContract/update",       expContract.updateContract);
router.post("/expContract/delete",       expContract.deleteContract);
router.post("/expContract/forQuotation", expContract.forQuotation);
router.post("/expContract/ratesFor",     expContract.ratesFor);       // contract rate lines for a company + route (rate auto-fill)

// ports (UN/LOCODE via FreightUtils, cached in the ports table)
router.post("/port/search", port.searchPorts);
router.post("/port/used",   port.markUsed);
router.post("/port/list",   port.listPorts);
router.post("/port/create", port.createPort);
router.post("/port/update", port.updatePort);
router.post("/port/delete", port.deletePort);


//  Company master (parties for bookings) + branches

router.post("/company/getCompanies", company.getCompanies);
router.post("/company/getCompany",   company.getCompany);
router.post("/company/create",       company.createCompany);
router.post("/company/update",       company.updateCompany);
router.post("/company/delete",       company.deleteCompany);


//  Export Billing (bills from the booking Rate tab)

router.post("/expBill/createFromBooking", expbill.createFromBooking);
router.post("/expBill/newFromBooking",    expbill.newFromBooking);
router.post("/expBill/getBookingRates",   expbill.getBookingRates);
router.post("/expBill/getBills",          expbill.getBills);
router.post("/expBill/getBill",           expbill.getBill);
router.post("/expBill/update",            expbill.updateBill);
router.post("/expBill/finalize",          expbill.finalizeBill);
router.post("/expBill/markPrinted",       expbill.markPrinted);
router.post("/expBill/cancel",            expbill.cancelBill);
router.post("/expBill/revertToDraft",     expbill.revertToDraft);   // final / printed → draft (keeps the bill no)
router.post("/expBill/delete",            expbill.deleteBill);
router.post("/expBill/getHistory",        expbill.getHistory);

// Export — Bill of Lading (one per booking)
router.post("/expBl/createFromBooking",  expbl.createFromBooking);
router.post("/expBl/getBls",             expbl.getBls);
router.post("/expBl/getBl",              expbl.getBl);
router.post("/expBl/update",             expbl.updateBl);
router.post("/expBl/applyToBooking",  expbl.applyToBooking);   // copy ticked BL changes to the booking (asked first)
router.post("/expBl/confirm",            expbl.confirmBl);
router.post("/expBl/revertToDraft",      expbl.revertToDraft);
router.post("/expBl/refreshFromBooking", expbl.refreshFromBooking);
router.post("/expBl/delete",             expbl.deleteBl);
router.post("/expBl/getHistory",         expbl.getHistory);







//  Recycle Bin

router.post("/recycle/getBin",   recycle.getBin);
router.post("/recycle/restore",  recycle.restore);
router.post("/recycle/purge",    recycle.purge);
router.post("/recycle/emptyBin", recycle.emptyBin);

// Masters → Custom Report (admins only)
// Home dashboard (one summary call per financial year)
const dashboard = require("../app/controllers/dashboard.controller");
router.post("/dashboard/summary", dashboard.getSummary);
router.post("/notifications/latest", dashboard.getNotifications);   // header bell

const report = require("../app/controllers/report.controller");
router.post("/report/sources", report.getSources);
router.post("/report/columns", report.getColumns);
router.post("/report/employees", report.getEmployees);
router.post("/report/run",     report.runReport);
router.post("/report/list",    report.listReports);
router.post("/report/save",    report.saveReport);
router.post("/report/delete",  report.deleteReport);

module.exports = router;
