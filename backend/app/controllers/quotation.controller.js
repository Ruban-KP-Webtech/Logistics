"use strict";

const path      = require("path");
const fs        = require("fs");
const multer    = require("multer");
const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const { logActivity } = require("./activityLog.controller");

const Op                       = Sequelize.Op;
const QuotationModel           = MODELS.quotation;
const QuotationVersionModel    = MODELS.quotationVersion;
const QuotationFollowupModel   = MODELS.quotationFollowup;
const QuotationAttachmentModel = MODELS.quotationAttachment;
const EnquiryModel             = MODELS.enquiry;
const EmployeeModel            = MODELS.employee;


// ─── Multer storage ───────────────────────────────────────────────────────────

const uploadDir = path.join(process.cwd(), "public", "quotation");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const quotationStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename:    (req, file, cb) => {
        const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        cb(null, `${Date.now()}-${safe}`);
    },
});
const uploadFile = multer({ storage: quotationStorage }).single("file");


// ─── Helpers ──────────────────────────────────────────────────────────────────

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};

const hasPermission = (employee, key) => {
    if (!employee) return false;
    if (Number(employee.is_admin) === 1) return true;
    let p = employee.permissions || employee.permission || {};
    if (typeof p === "string") { try { p = JSON.parse(p); } catch { p = {}; } }
    return p?.[key] === true || p?.[key]?.view === true;
};

const QUOTATION_FIELDS = [
    "customerType", "company", "branch", "contactName", "email", "designation",
    "mobile", "landline", "address",
    "quotationDate", "quotationRef", "applicableTo", "quotationType",
    "salesContact", "pricingExecutive", "template",
    "shipmentType", "placeOfReceipt", "originPort", "destinationPort",
    "placeOfDelivery", "noOfPackages", "packageType", "shipmentTerm",
    "cargoType", "dgCargo", "wtUnit", "netWt", "grossWt", "chargeWt",
    "overseasAgent", "partyRef", "additionalInfo1", "additionalInfo2",
    "invoiceValue", "invoiceCurrency", "pickupLocation", "deliveryLocation",
    "description", "remarks", "termsConditions",
    // schedule
    "cutOffDate", "etd", "eta", "transitTime", "pickupDeliveryTerm",
    // FCL
    "noOfContainer", "stuffingType", "containers", "packageDetails",
    // AIR
    "volumetricWeight", "stackable", "airLiner", "flight",
    // SEA
    "volumeCbm", "liner", "vessel", "voyageNo",
];


const generateQuotationNo = async () => {
    const last = await QuotationModel.findOne({
        where:      { quotationNo: { [Op.like]: "LOGISTICS-QTN-%" } },
        order:      [["id", "DESC"]],
        attributes: ["quotationNo"],
    });
    let next = 1;
    if (last?.quotationNo) {
        const n = parseInt(last.quotationNo.split("-").pop(), 10);
        if (!isNaN(n)) next = n + 1;
    }
    return `LOGISTICS-QTN-${String(next).padStart(5, "0")}`;
};


// ─── Quotations ───────────────────────────────────────────────────────────────

// POST quotation/getQuotations
const getQuotations = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "quotation")) return res.status(403).json({ status: 0, message: "Access denied" });

        const {
            limit = 10, offset = 0,
            quotationNo, quotationRef, contactName, company, shipmentType,
            shipmentTerm, customerType, quotationType, template, status,
            dateFrom, dateTo,
        } = req.body || {};

        const where = {};
        if (status !== null && status !== undefined && status !== "null") where.status = Number(status);
        else where.status = { [Op.in]: [0, 1] };

        if (quotationNo?.trim())  where.quotationNo  = { [Op.like]: `%${quotationNo.trim()}%` };
        if (quotationRef?.trim()) where.quotationRef = { [Op.like]: `%${quotationRef.trim()}%` };
        if (contactName?.trim())  where.contactName  = { [Op.like]: `%${contactName.trim()}%` };
        if (company?.trim())      where.company      = { [Op.like]: `%${company.trim()}%` };
        if (shipmentType)         where.shipmentType  = shipmentType;
        if (shipmentTerm)         where.shipmentTerm  = shipmentTerm;
        if (customerType)         where.customerType  = customerType;
        if (quotationType)        where.quotationType = quotationType;
        if (template)             where.template      = template;

        if (dateFrom || dateTo) {
            where.createdAt = {};
            if (dateFrom) where.createdAt[Op.gte] = new Date(`${dateFrom}T00:00:00`);
            if (dateTo)   where.createdAt[Op.lte] = new Date(`${dateTo}T23:59:59`);
        }

        const { rows, count } = await QuotationModel.findAndCountAll({
            where, order: [["id", "DESC"]],
            limit: parseInt(limit) || 10, offset: parseInt(offset) || 0,
        });

        // log VIEW (plain list) or SEARCH (filters applied)
        const filters = {};
        ["quotationNo","quotationRef","contactName","company","shipmentType",
         "shipmentTerm","customerType","quotationType","template","dateFrom","dateTo","status"]
            .forEach((k) => { if (req.body?.[k]) filters[k] = req.body[k]; });
        const hasFilters = Object.keys(filters).length > 0;
        logActivity(req, me, {
            module: "QUOTATION",
            action: hasFilters ? "SEARCH" : "VIEW",
            description: hasFilters
                ? `Searched quotations (${Object.entries(filters).map(([k, v]) => `${k}: ${v}`).join(", ")})`
                : "Viewed quotation listing",
            meta: hasFilters ? filters : null,
        });

        return res.json({ status: 1, message: "Quotations fetched successfully", count, data: rows });
    } catch (err) {
        console.error("getQuotations:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};








const DATE_FIELDS = ["quotationDate", "cutOffDate", "etd", "eta"];

const cleanVal = (f, v) => {
    if (f === "dgCargo") return Boolean(v);
    if (DATE_FIELDS.includes(f)) {
        // empty, "Invalid date", or unparseable → null
        return (v && v !== "Invalid date" && !isNaN(new Date(v).getTime())) ? v : null;
    }
    return v === "" ? null : v;   // keep arrays/objects (containers, applicableTo) intact
};


// POST quotation/create
const createQuotation = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "quotation")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.company?.trim()) return res.status(400).json({ status: 0, message: "Company is required" });

        const data = { created_by_id: me.id, status: b.status !== undefined ? Number(b.status) : 1 };
        QUOTATION_FIELDS.forEach((f) => {
            if (b[f] !== undefined) data[f] = cleanVal(f, b[f]);
            // if (b[f] !== undefined) data[f] = f === "dgCargo" ? Boolean(b[f]) : (b[f] || null);
        });
        if (b.enquiryId) data.enquiryId = b.enquiryId;
        data.quotationNo = await generateQuotationNo();

        const created = await QuotationModel.create(data);

        logActivity(req, me, {
            module: "QUOTATION", action: "CREATE", recordId: created.id,
            description: `Created quotation '${created.quotationNo}' — ${created.company}`,
        });

        return res.json({ status: 1, message: "Quotation created successfully", data: created });
    } catch (err) {
        console.error("createQuotation:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST quotation/update  (also soft delete { id, status: 2 })
const updateQuotation = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "quotation")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Quotation id required" });

        const quotation = await QuotationModel.findByPk(b.id);
        if (!quotation) return res.status(400).json({ status: 0, message: "Quotation not found" });

        const data = { updated_by_id: me.id };
        QUOTATION_FIELDS.forEach((f) => {
            if (b[f] !== undefined) data[f] = cleanVal(f, b[f]);
            // if (b[f] !== undefined) data[f] = f === "dgCargo" ? Boolean(b[f]) : b[f];
        });
        if (b.status !== undefined) data.status = Number(b.status);

        await quotation.update(data);

        const isDelete = Number(b.status) === 2;
        logActivity(req, me, {
            module: "QUOTATION",
            action: isDelete ? "DELETE" : "UPDATE",
            recordId: quotation.id,
            description: isDelete
                ? `Deleted quotation '${quotation.quotationNo}' (moved to recycle bin)`
                : `Updated quotation '${quotation.quotationNo}' — ${quotation.company}`,
            meta: { changedFields: Object.keys(data).filter((k) => k !== "updated_by_id") },
        });

        return res.json({ status: 1, message: "Quotation updated successfully", data: quotation });
    } catch (err) {
        console.error("updateQuotation:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST quotation/bulkUpdate  { ids: [], status: 2 }
const bulkUpdateQuotations = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "quotation")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { ids, status } = req.body || {};
        if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ status: 0, message: "ids array required" });
        if (status === undefined) return res.status(400).json({ status: 0, message: "status required" });

        const [affected] = await QuotationModel.update(
            { status: Number(status), updated_by_id: me.id },
            { where: { id: { [Op.in]: ids } } }
        );

        logActivity(req, me, {
            module: "QUOTATION",
            action: Number(status) === 2 ? "DELETE" : "UPDATE",
            description: `Bulk ${Number(status) === 2 ? "deleted" : "updated"} ${affected} quotation(s)`,
            meta: { ids, status: Number(status) },
        });

        return res.json({ status: 1, message: `${affected} quotation(s) updated`, affected });
    } catch (err) {
        console.error("bulkUpdateQuotations:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST quotation/convertFromEnquiry  { enquiryId }
const convertFromEnquiry = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "quotation")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { enquiryId } = req.body || {};
        if (!enquiryId) return res.status(400).json({ status: 0, message: "enquiryId required" });

        const enq = await EnquiryModel.findByPk(enquiryId);
        if (!enq) return res.status(400).json({ status: 0, message: "Enquiry not found" });

        // MariaDB hands JSON columns back as text
        const arr = (v) => { if (Array.isArray(v)) return v; try { const x = JSON.parse(v || "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };

        const data = {
            enquiryId:        enq.id,
            customerType:     enq.customerType || "EXISTING_COMPANY",
            company:          enq.company,
            branch:           enq.branch,
            contactName:      enq.contactName,
            email:            enq.email,
            designation:      enq.designation,
            mobile:           enq.mobile || enq.phone,
            landline:         enq.landline,
            address:          enq.address,
            quotationDate:    new Date().toISOString().slice(0, 10),
            quotationRef:     enq.enquiryNo || null,
            applicableTo:     arr(enq.applicableTo),
            salesContact:     enq.salesContact,
            template:         enq.template,
            quotationType:    "NORMAL",
            shipmentType:     enq.shipmentType,
            placeOfReceipt:   enq.placeOfReceipt,
            originPort:       enq.originPort,
            destinationPort:  enq.destinationPort,
            placeOfDelivery:  enq.placeOfDelivery,
            noOfContainer:    enq.noOfContainer,
            containers:       arr(enq.containers),
            packageDetails:   enq.packageDetails,
            volumeCbm:        enq.volume,
            noOfPackages:     enq.noOfPackages,
            packageType:      enq.packageType,
            shipmentTerm:     enq.shipmentTerm,
            cargoType:        enq.cargoType,
            dgCargo:          enq.dgCargo,
            wtUnit:           enq.wtUnit,
            netWt:            enq.netWt,
            grossWt:          enq.grossWt,
            chargeWt:         enq.chargeWt,
            invoiceValue:     enq.invoiceValue,
            invoiceCurrency:  enq.invoiceCurrency,
            pickupLocation:   enq.pickupLocation,
            deliveryLocation: enq.deliveryLocation,
            description:      enq.description,
            remarks:         enq.remarks,
            created_by_id:    me.id,
            status:           1,
        };
        data.quotationNo = await generateQuotationNo();

        const created = await QuotationModel.create(data);

        // mark enquiry as quoted (status 3) so it drops off the active list
        await enq.update({ status: 3, updated_by_id: me.id });

        logActivity(req, me, {
            module: "QUOTATION", action: "CONVERT", recordId: created.id,
            description: `Converted enquiry '${enq.enquiryNo}' → quotation '${created.quotationNo}'`,
            meta: { enquiryId: enq.id, quotationId: created.id },
        });

        return res.json({ status: 1, message: "Enquiry converted to quotation successfully", data: created });
    } catch (err) {
        console.error("convertFromEnquiry:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Quotation Versions ───────────────────────────────────────────────────────

const getVersions = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { quotationId } = req.body || {};
        if (!quotationId) return res.status(400).json({ status: 0, message: "quotationId required" });

        const data = await QuotationVersionModel.findAll({
            where: { quotationId, status: 1 }, order: [["id", "DESC"]],
        });
        return res.json({ status: 1, message: "Versions fetched successfully", data });
    } catch (err) {
        console.error("getVersions:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



const addVersion = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        if (!b.quotationId) return res.status(400).json({ status: 0, message: "quotationId required" });

        const count = await QuotationVersionModel.count({ where: { quotationId: b.quotationId } });

 const created = await QuotationVersionModel.create({
    quotationId:   b.quotationId,
    versionNo:     b.versionNo || `V${count + 1}`,
    // versionDate:   b.versionDate || new Date().toISOString().slice(0, 10),
    versionDate:  (b.versionDate && !isNaN(new Date(b.versionDate).getTime())) ? b.versionDate : new Date().toISOString().slice(0, 10),
    validityDays:  b.validityDays || null,        // ← add
    // validityDate:  b.validityDate || null,
    validityDate: (b.validityDate && b.validityDate !== "Invalid date" && !isNaN(new Date(b.validityDate).getTime())) ? b.validityDate : null,
    versionStatus: b.versionStatus || "DRAFT",
    remark:        b.remark || null,
    approvedBy:    b.approvedBy || null,
    charges:       Array.isArray(b.charges) ? b.charges : [],
    netTotal:      b.netTotal   || 0,
    gstTotal:      b.gstTotal    || 0,
    grossTotal:    b.grossTotal  || 0,
    roundingMode:  b.roundingMode || "NONE",       // ← string now
    amountInWords: b.amountInWords || null,
    printFormat:   b.printFormat   || null,
    createdByName: b.createdBy || me.name || me.username || "ADMIN",  // ← map createdBy → createdByName
    created_by_id: me.id,
});


        logActivity(req, me, {
            module: "QUOTATION_VERSION", action: "CREATE", recordId: created.id,
            description: `Added version '${created.versionNo}' to quotation #${b.quotationId}`,
            meta: { quotationId: b.quotationId, versionStatus: created.versionStatus, grossTotal: created.grossTotal },
        });

        return res.json({ status: 1, message: "Version added successfully", data: created });
    } catch (err) {
        console.error("addVersion:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



const updateVersion = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Version id required" });

        const row = await QuotationVersionModel.findByPk(b.id);
        if (!row) return res.status(400).json({ status: 0, message: "Version not found" });


const fields = [
    "versionNo", "versionDate", "validityDays", "validityDate", "versionStatus", "remark", "approvedBy",
    "charges", "netTotal", "gstTotal", "grossTotal", "roundingMode", "amountInWords", "printFormat",
];
const data = {};
fields.forEach((f) => { if (b[f] !== undefined) data[f] = b[f]; });
if (b.createdBy !== undefined) data.createdByName = b.createdBy;   // ← map




        // ── sanitize date keys (empty / "Invalid date" → null) ──
        ["versionDate", "validityDate"].forEach((k) => {
            if (data[k] !== undefined && (data[k] === "" || data[k] === "Invalid date" || isNaN(new Date(data[k]).getTime()))) {
                data[k] = null;
            }
        });

        
if (b.delete === true) data.status = 2;
await row.update(data);



        logActivity(req, me, {
            module: "QUOTATION_VERSION",
            action: b.delete === true ? "DELETE" : "UPDATE",
            recordId: row.id,
            description: b.delete === true
                ? `Deleted version '${row.versionNo}' from quotation #${row.quotationId}`
                : `Updated version '${row.versionNo}' on quotation #${row.quotationId}`,
        });

        return res.json({ status: 1, message: "Version updated successfully", data: row });
    } catch (err) {
        console.error("updateVersion:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Follow-ups (Progress Updates) ────────────────────────────────────────────

const getUpdates = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { quotationId } = req.body || {};
        if (!quotationId) return res.status(400).json({ status: 0, message: "quotationId required" });

        const rows = await QuotationFollowupModel.findAll({
            where:   { quotationId, status: 1 }, order: [["id", "DESC"]],
            include: [{ model: EmployeeModel, as: "createdBy", attributes: ["id", "firstname", "lastname", "email"] }],
        });
        const data = rows.map((r) => {
            const j = r.toJSON(); const emp = j.createdBy;
            j.createdBy = emp ? `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || emp.email : "-";
            return j;
        });

        logActivity(req, me, {
            module: "QUOTATION", action: "OPEN", recordId: Number(quotationId),
            description: `Opened quotation #${quotationId} (progress updates)`,
        });

        return res.json({ status: 1, message: "Follow-ups fetched successfully", data });
    } catch (err) {
        console.error("getUpdates:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const addFollowUp = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        if (!b.quotationId)   return res.status(400).json({ status: 0, message: "quotationId required" });
        if (!b.followType)    return res.status(400).json({ status: 0, message: "Follow Type required" });
        if (!b.contactPerson) return res.status(400).json({ status: 0, message: "Contact Person required" });
        if (!b.visitDate)     return res.status(400).json({ status: 0, message: "Visit Date required" });
        if (!b.callActivity)  return res.status(400).json({ status: 0, message: "Call Activity required" });

        const created = await QuotationFollowupModel.create({
            quotationId:      b.quotationId,
            followType:       b.followType,
            contactPerson:    b.contactPerson,
            visitDate:        b.visitDate,
            nextFollowupDate: b.nextFollowupDate || null,
            inTime:           b.inTime  || null,
            outTime:          b.outTime || null,
            callActivity:     b.callActivity,
            nextAction:       b.nextAction || null,
            created_by_id:    me.id,
        });

        logActivity(req, me, {
            module: "QUOTATION_FOLLOWUP", action: "CREATE", recordId: created.id,
            description: `Added ${b.followType} follow-up on quotation #${b.quotationId}`,
            meta: { quotationId: b.quotationId, followType: b.followType, contactPerson: b.contactPerson },
        });

        return res.json({ status: 1, message: "Follow-up saved successfully", data: created });
    } catch (err) {
        console.error("addFollowUp:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const updateFollowUp = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Follow-up id required" });

        const row = await QuotationFollowupModel.findByPk(b.id);
        if (!row) return res.status(400).json({ status: 0, message: "Follow-up not found" });
        const fields = ["followType", "contactPerson", "visitDate", "nextFollowupDate", "inTime", "outTime", "callActivity", "nextAction"];
        const data = {};
        fields.forEach((f) => { if (b[f] !== undefined) data[f] = b[f]; });
        await row.update(data);

        logActivity(req, me, {
            module: "QUOTATION_FOLLOWUP", action: "UPDATE", recordId: row.id,
            description: `Updated follow-up #${row.id} on quotation #${row.quotationId}`,
        });

        return res.json({ status: 1, message: "Follow-up updated successfully", data: row });
    } catch (err) {
        console.error("updateFollowUp:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Attachments ──────────────────────────────────────────────────────────────

const getAttachments = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { quotationId } = req.body || {};
        if (!quotationId) return res.status(400).json({ status: 0, message: "quotationId required" });
        const data = await QuotationAttachmentModel.findAll({ where: { quotationId, status: 1 }, order: [["id", "DESC"]] });
        return res.json({ status: 1, message: "Attachments fetched successfully", data });
    } catch (err) {
        console.error("getAttachments:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const uploadAttachment = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        uploadFile(req, res, async (uploadErr) => {
            try {
                if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });
                const { quotationId } = req.body || {};
                if (!quotationId) return res.status(400).json({ status: 0, message: "quotationId required" });
                if (!req.file)    return res.status(400).json({ status: 0, message: "No file uploaded" });
                const created = await QuotationAttachmentModel.create({
                    quotationId, filename: req.file.filename, originalName: req.file.originalname, created_by_id: me.id,
                });

                logActivity(req, me, {
                    module: "QUOTATION_ATTACHMENT", action: "UPLOAD", recordId: created.id,
                    description: `Uploaded attachment '${req.file.originalname}' to quotation #${quotationId}`,
                    meta: { filename: req.file.filename },
                });

                return res.json({ status: 1, message: "Attachment uploaded successfully", data: created });
            } catch (e) {
                console.error("uploadAttachment (inner):", e);
                return res.status(500).json({ status: 0, message: "Server error", error: e.message });
            }
        });
    } catch (err) {
        console.error("uploadAttachment:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const deleteAttachment = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { id } = req.body || {};
        if (!id) return res.status(400).json({ status: 0, message: "Attachment id required" });
        const row = await QuotationAttachmentModel.findByPk(id);
        if (!row) return res.status(400).json({ status: 0, message: "Attachment not found" });
        await row.update({ status: 2 });

        logActivity(req, me, {
            module: "QUOTATION_ATTACHMENT", action: "DELETE", recordId: row.id,
            description: `Deleted attachment '${row.originalName || row.filename}' from quotation #${row.quotationId}`,
        });

        return res.json({ status: 1, message: "Attachment deleted successfully" });
    } catch (err) {
        console.error("deleteAttachment:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// POST get-enquiry   { company } | { email } | { mobile }
const getEnquiry = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const company = (req.body.company || "").trim();
        const email   = (req.body.email   || "").trim();
        const mobile  = (req.body.mobile  || "").trim();
        if (!company && !email && !mobile) return res.json({ status: 0, data: null });

        const where = { status: { [Op.in]: [0, 1, 3] } };
        if (company) where.company = { [Op.like]: `%${company}%` };
        if (email)   where.email   = email;
        if (mobile)  where.mobile  = mobile;

        // match the most recent existing enquiry for this customer
        const found = await EnquiryModel.findOne({
            where,
            order: [["createdAt", "DESC"]],
        });

        if (!found) return res.json({ status: 0, data: null });

        const j = found.toJSON();
        // drop identity/audit fields so nothing carries into the new enquiry
        ["id", "enquiryNo", "createdAt", "updatedAt", "created_by_id", "updated_by_id", "status"]
            .forEach((k) => delete j[k]);

        return res.json({ status: 1, data: j });
    } catch (error) {
        console.error("getLead:", error);
        return res.status(500).json({ status: 0, message: "Server error", error: error.message });
    }
};




module.exports = {
    getEnquiry , getQuotations, createQuotation, updateQuotation, bulkUpdateQuotations, convertFromEnquiry,
    getVersions, addVersion, updateVersion,
    getUpdates, addFollowUp, updateFollowUp,
    getAttachments, uploadAttachment, deleteAttachment,
};