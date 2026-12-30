"use strict";

const path      = require("path");
const multer    = require("multer");
const Sequelize = require("sequelize");
const env       = require("dotenv");
const fs = require("fs");   // move to top with the other requires

env.config();


const MODELS  = require("../models");
const appUtil = require("../appUtil");

const Op                  = Sequelize.Op;

const LeadModel           = MODELS.lead;
const LeadFollowupModel   = MODELS.leadFollowup;
const LeadAttachmentModel = MODELS.leadAttachment;

const EmployeeModel       = MODELS.employee;

const EnquiryModel           = MODELS.enquiry;


//
const { logActivity } = require("./activityLog.controller");



// ─── Multer storage ───────────────────────────────────────────────────────────


const uploadDir = path.join(process.cwd(), "public", "lead");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const leadStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        cb(null, `${Date.now()}-${safe}`);
    },
});

const uploadFile         = multer({ storage: leadStorage }).single("file");
const uploadBusinessCard = multer({ storage: leadStorage }).single("businessCard");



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
    if (typeof p === "string") {
        try { p = JSON.parse(p); } catch { p = {}; }
    }
    return p?.[key] === true || p?.[key]?.view === true;
};

const parseContacts = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
        try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; }
        catch { return []; }
    }
    return [];
};



// ─── Leads ────────────────────────────────────────────────────────────────────

// POST lead/getLeads
const getLeads = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "leads")) return res.status(403).json({ status: 0, message: "Access denied" });

        const {
            limit = 10, offset = 0,
            companyName, salesContact, domesticOverseas, country,
            prospect, leadSource, cargoType, serviceType, template,
            dateFrom, dateTo, status,
        } = req.body || {};

        const where = {};

        // exclude recycle-binned by default
        if (status !== null && status !== undefined && status !== "null") {
            where.status = Number(status);
        } else {
            where.status = { [Op.in]: [0, 1, 3] };
        }

        if (companyName?.trim())  where.companyName  = { [Op.like]: `%${companyName.trim()}%` };
        if (salesContact?.trim()) where.salesContact = { [Op.like]: `%${salesContact.trim()}%` };
        if (domesticOverseas)     where.domesticOverseas = domesticOverseas;
        if (country)              where.country      = country;
        if (prospect)             where.prospect     = prospect;
        if (leadSource)           where.leadSource   = leadSource;
        if (cargoType)            where.cargoType    = cargoType;
        if (serviceType)          where.serviceType  = serviceType;
        if (template)             where.template     = template;

        if (dateFrom || dateTo) {
            where.createdAt = {};
            if (dateFrom) where.createdAt[Op.gte] = new Date(`${dateFrom}T00:00:00`);
            if (dateTo)   where.createdAt[Op.lte] = new Date(`${dateTo}T23:59:59`);
        }

        const { rows, count } = await LeadModel.findAndCountAll({
            where,
            order:  [["id", "DESC"]],
            limit:  parseInt(limit)  || 10,
            offset: parseInt(offset) || 0,
        });


    const filters = {};
    ["companyName","salesContact","domesticOverseas","country","prospect",
     "leadSource","cargoType","serviceType","template","dateFrom","dateTo","status"]
        .forEach((k) => { if (req.body?.[k]) filters[k] = req.body[k]; });
 
    const hasFilters = Object.keys(filters).length > 0;
    logActivity(req, me, {
        module: "LEAD",
        action: hasFilters ? "SEARCH" : "VIEW",
        description: hasFilters
            ? `Searched leads (${Object.entries(filters).map(([k, v]) => `${k}: ${v}`).join(", ")})`
            : "Viewed lead listing",
        meta: hasFilters ? filters : null,
    });


        return res.json({ status: 1, message: "Leads fetched successfully", count, data: rows });
    } catch (err) {
        console.error("getLeads:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/create
const createLead = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "leads")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.companyName?.trim()) {
            return res.status(400).json({ status: 0, message: "Company Name is required" });
        }

        const created = await LeadModel.create({
            companyName:      b.companyName.trim(),
            companyProfile:   b.companyProfile   || null,
            website:          b.website          || null,
            domesticOverseas: b.domesticOverseas || null,
            applicableTo:     b.applicableTo     || null,
            cargoType:        b.cargoType        || null,
            serviceType:      b.serviceType      || null,
            prospect:         b.prospect         || null,
            leadSource:       b.leadSource       || null,
            salesContact:     b.salesContact     || null,
            address:          b.address          || null,
            city:             b.city             || null,
            state:            b.state            || null,
            country:          b.country          || null,
            pinCode:          b.pinCode          || null,
            contacts:         parseContacts(b.contacts),
            nextFollowupDate: b.nextFollowupDate || null,
            status:           b.status !== undefined ? Number(b.status) : 1,
            created_by_id:    me.id,
        });


        logActivity(req, me, {
    module: "LEAD", action: "CREATE", recordId: created.id,
    description: `Created lead '${created.companyName}'`,
});


        return res.json({ status: 1, message: "Lead created successfully", data: created });
    } catch (err) {
        console.error("createLead:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/update  (also used for soft delete with { id, status: 2 })
const updateLead = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "leads")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Lead id required" });

        const lead = await LeadModel.findByPk(b.id);
        if (!lead) return res.status(400).json({ status: 0, message: "Lead not found" });

        const fields = [
            "companyName", "companyProfile", "website", "domesticOverseas",
            "applicableTo", "cargoType", "serviceType", "prospect", "leadSource",
            "salesContact", "address", "city", "state", "country", "pinCode",
            "nextFollowupDate",
        ];

        const data = { updated_by_id: me.id };
        fields.forEach((f) => { if (b[f] !== undefined) data[f] = b[f]; });
        if (b.contacts !== undefined) data.contacts = parseContacts(b.contacts);
        if (b.status   !== undefined) data.status   = Number(b.status);

        await lead.update(data);

    const isDelete = Number(b.status) === 2;
    logActivity(req, me, {
        module: "LEAD",
        action: isDelete ? "DELETE" : "UPDATE",
        recordId: lead.id,
        description: isDelete
            ? `Deleted lead '${lead.companyName}' (moved to recycle bin)`
            : `Updated lead '${lead.companyName}'`,
        meta: { changedFields: Object.keys(data).filter((k) => k !== "updated_by_id") },
    });


        return res.json({ status: 1, message: "Lead updated successfully", data: lead });
    } catch (err) {
        console.error("updateLead:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/bulkUpdate  { ids: [], status: 2 }
const bulkUpdateLeads = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "leads")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { ids, status } = req.body || {};
        if (!Array.isArray(ids) || !ids.length) {
            return res.status(400).json({ status: 0, message: "ids array required" });
        }
        if (status === undefined) {
            return res.status(400).json({ status: 0, message: "status required" });
        }

        const [affected] = await LeadModel.update(
            { status: Number(status), updated_by_id: me.id },
            { where: { id: { [Op.in]: ids } } }
        );

logActivity(req, me, {
    module: "LEAD",
    action: Number(status) === 2 ? "DELETE" : "UPDATE",
    description: `Bulk ${Number(status) === 2 ? "deleted" : "updated"} ${affected} lead(s)`,
    meta: { ids, status: Number(status) },
});
 


        return res.json({ status: 1, message: `${affected} lead(s) updated`, affected });
    } catch (err) {
        console.error("bulkUpdateLeads:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/uploadBusinessCard  (FormData: leadId, businessCard)
const uploadLeadBusinessCard = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "leads")) return res.status(403).json({ status: 0, message: "Access denied" });

        uploadBusinessCard(req, res, async (uploadErr) => {
            try {
                if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

                const { leadId } = req.body || {};
                if (!leadId)    return res.status(400).json({ status: 0, message: "leadId required" });
                if (!req.file)  return res.status(400).json({ status: 0, message: "No file uploaded" });

                const lead = await LeadModel.findByPk(leadId);
                if (!lead) return res.status(400).json({ status: 0, message: "Lead not found" });

                await lead.update({ businessCard: req.file.filename, updated_by_id: me.id });

                logActivity(req, me, {
    module: "LEAD", action: "UPLOAD", recordId: lead.id,
    description: `Uploaded business card for '${lead.companyName}'`,
    meta: { filename: req.file.filename },
});


                return res.json({ status: 1, message: "Business card uploaded successfully", data: lead });
            } catch (innerErr) {
                console.error("uploadLeadBusinessCard (inner):", innerErr);
                return res.status(500).json({ status: 0, message: "Server error", error: innerErr.message });
            }
        });
    } catch (err) {
        console.error("uploadLeadBusinessCard:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// ─── Follow-ups (Progress Updates / Call Activity) ────────────────────────────

// POST lead/getUpdates  { leadId }
const getUpdates = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { leadId } = req.body || {};
        if (!leadId) return res.status(400).json({ status: 0, message: "leadId required" });

const rows = await LeadFollowupModel.findAll({
    where:   { leadId, status: 1 },
    order:   [["id", "DESC"]],
    include: [{
        model:      EmployeeModel,
        as:         "createdBy",
        attributes: ["id", "firstname", "lastname", "email"],
    }],
});

const data = rows.map((r) => {
    const j   = r.toJSON();
    const emp = j.createdBy;
    j.createdBy = emp
        ? `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || emp.email
        : "-";
    return j;
});

logActivity(req, me, {
    module: "LEAD", action: "OPEN", recordId: Number(leadId),
    description: `Opened lead #${leadId} (progress updates)`,
});


        return res.json({ status: 1, message: "Follow-ups fetched successfully", data });
    } catch (err) {
        console.error("getUpdates:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/addFollowUp
const addFollowUp = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const b = req.body || {};
        if (!b.leadId)        return res.status(400).json({ status: 0, message: "leadId required" });
        if (!b.followType)    return res.status(400).json({ status: 0, message: "Follow Type required" });
        if (!b.contactPerson) return res.status(400).json({ status: 0, message: "Contact Person required" });
        if (!b.visitDate)     return res.status(400).json({ status: 0, message: "Visit Date required" });
        if (!b.callActivity)  return res.status(400).json({ status: 0, message: "Call Activity required" });

        const created = await LeadFollowupModel.create({
            leadId:           b.leadId,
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

        // keep the lead's next followup date in sync
        if (b.nextFollowupDate) {
            await LeadModel.update(
                { nextFollowupDate: b.nextFollowupDate },
                { where: { id: b.leadId } }
            );
        }

        logActivity(req, me, {
    module: "LEAD_FOLLOWUP", action: "CREATE", recordId: created.id,
    description: `Added ${b.followType} follow-up on lead #${b.leadId}`,
    meta: { leadId: b.leadId, followType: b.followType, contactPerson: b.contactPerson },
});

        return res.json({ status: 1, message: "Follow-up saved successfully", data: created });
    } catch (err) {
        console.error("addFollowUp:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/updateFollowUp
const updateFollowUp = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Follow-up id required" });

        const row = await LeadFollowupModel.findByPk(b.id);
        if (!row) return res.status(400).json({ status: 0, message: "Follow-up not found" });

        const fields = ["followType", "contactPerson", "visitDate", "nextFollowupDate",
                        "inTime", "outTime", "callActivity", "nextAction"];
        const data = {};
        fields.forEach((f) => { if (b[f] !== undefined) data[f] = b[f]; });

        await row.update(data);


        logActivity(req, me, {
    module: "LEAD_FOLLOWUP", action: "UPDATE", recordId: row.id,
    description: `Updated follow-up #${row.id} on lead #${row.leadId}`,
});

        return res.json({ status: 1, message: "Follow-up updated successfully", data: row });
    } catch (err) {
        console.error("updateFollowUp:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// ─── Attachments ──────────────────────────────────────────────────────────────

// POST lead/getAttachments  { leadId }
const getAttachments = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { leadId } = req.body || {};
        if (!leadId) return res.status(400).json({ status: 0, message: "leadId required" });

        const data = await LeadAttachmentModel.findAll({
            where: { leadId, status: 1 },
            order: [["id", "DESC"]],
        });

        return res.json({ status: 1, message: "Attachments fetched successfully", data });
    } catch (err) {
        console.error("getAttachments:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/uploadAttachment  (FormData: leadId, file)
const uploadAttachment = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        uploadFile(req, res, async (uploadErr) => {
            try {
                if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

                const { leadId } = req.body || {};
                if (!leadId)   return res.status(400).json({ status: 0, message: "leadId required" });
                if (!req.file) return res.status(400).json({ status: 0, message: "No file uploaded" });

                const created = await LeadAttachmentModel.create({
                    leadId,
                    filename:      req.file.filename,
                    originalName:  req.file.originalname,
                    created_by_id: me.id,
                });

                logActivity(req, me, {
    module: "LEAD_ATTACHMENT", action: "UPLOAD", recordId: created.id,
    description: `Uploaded attachment '${req.file.originalname}' to lead #${leadId}`,
    meta: { filename: req.file.filename },
});
 


                return res.json({ status: 1, message: "Attachment uploaded successfully", data: created });
            } catch (innerErr) {
                console.error("uploadAttachment (inner):", innerErr);
                return res.status(500).json({ status: 0, message: "Server error", error: innerErr.message });
            }
        });
    } catch (err) {
        console.error("uploadAttachment:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST lead/deleteAttachment  { id }
const deleteAttachment = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { id } = req.body || {};
        if (!id) return res.status(400).json({ status: 0, message: "Attachment id required" });

        const row = await LeadAttachmentModel.findByPk(id);
        if (!row) return res.status(400).json({ status: 0, message: "Attachment not found" });

        await row.update({ status: 2 });


        logActivity(req, me, {
    module: "LEAD_ATTACHMENT", action: "DELETE", recordId: row.id,
    description: `Deleted attachment '${row.originalName || row.filename}' from lead #${row.leadId}`,
});

        return res.json({ status: 1, message: "Attachment deleted successfully" });
    } catch (err) {
        console.error("deleteAttachment:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// POST lead/convertToEnquiry  { leadId }
const convertToEnquiry = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "enquiry")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { leadId } = req.body || {};
        if (!leadId) return res.status(400).json({ status: 0, message: "leadId required" });

        const lead = await LeadModel.findByPk(leadId);
        if (!lead) return res.status(400).json({ status: 0, message: "Lead not found" });

        // first contact (if any) becomes the enquiry contact
        const contacts = parseContacts(lead.contacts);
        const primary  = contacts.find(c => c.keyPerson) || contacts[0] || {};

        const enquiry = await EnquiryModel.create({
            customerType:    "EXISTING_COMPANY",
            company:         lead.companyName,
            contactName:     primary.name || null,
            designation:     primary.designation || null,
            phone:          primary.phone || null,
            enquiryNo :      await generateEnquiryNo(),
            email:           primary.email || null,
            address:         lead.address || null,
            applicableTo:    lead.domesticOverseas || lead.applicableTo || null,
            enquiryProspect: lead.prospect || null,
            salesContact:    lead.salesContact || null,
            cargoType:       lead.cargoType || null,
            enquiryDate:     new Date().toISOString().slice(0, 10),
            created_by_id:   me.id,
            status:          1,
        });

        // mark the lead as converted (status 3), or keep it open — your choice
        await lead.update({ status: 3, updated_by_id: me.id });

        return res.json({ status: 1, message: "Lead converted to enquiry successfully", data: enquiry });
    } catch (err) {
        console.error("convertToEnquiry:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



const generateEnquiryNo = async () => {
    // find the highest existing sequence for the LOGISTICS-ENQ- prefix
    const last = await EnquiryModel.findOne({
        where:      { enquiryNo: { [Op.like]: "LOGISTICS-ENQ-%" } },
        order:      [["id", "DESC"]],
        attributes: ["enquiryNo"],
    });

    let next = 1;
    if (last?.enquiryNo) {
        const n = parseInt(last.enquiryNo.split("-").pop(), 10);
        if (!isNaN(n)) next = n + 1;
    }
    return `LOGISTICS-ENQ-${String(next).padStart(5, "0")}`;   // LOGISTICS-ENQ-00001
};



// ─── Exports ──────────────────────────────────────────────────────────────────

// POST lead/runFollowupReminders  { dryRun?: true }   (admin only)
//   Runs today's follow-up reminder now — dryRun lists who would get a mail without sending.
//   Leads already mailed today are skipped either way.
const runFollowupReminders = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (Number(me.is_admin) !== 1) return res.status(403).json({ status: 0, message: "Admins only" });
        const { runLeadFollowupReminders } = require("../jobs/leadFollowupReminder.job");
        const result = await runLeadFollowupReminders({ dryRun: !!req.body?.dryRun });
        return res.json({ status: 1, message: result.employees.length ? "Reminders processed" : "No follow-ups due today", data: result });
    } catch (err) {
        console.error("runFollowupReminders:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = {
    runFollowupReminders,
    getLeads,
    createLead,
    updateLead,
    bulkUpdateLeads,
    uploadLeadBusinessCard,

    getUpdates,
    addFollowUp,
    updateFollowUp,

    getAttachments,
    uploadAttachment,
    deleteAttachment,


    convertToEnquiry
};