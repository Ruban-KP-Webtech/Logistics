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

const Op                     = Sequelize.Op;
const EnquiryModel           = MODELS.enquiry;
const EnquiryFollowupModel   = MODELS.enquiryFollowup;
const EnquiryAttachmentModel = MODELS.enquiryAttachment;
const EmployeeModel          = MODELS.employee;




const LeadModel     = MODELS.lead;


// ─── Multer storage ───────────────────────────────────────────────────────────

const uploadDir = path.join(process.cwd(), "public", "enquiry");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const enquiryStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename:    (req, file, cb) => {
        const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        cb(null, `${Date.now()}-${safe}`);
    },
});

const uploadFile         = multer({ storage: enquiryStorage }).single("file");
const uploadBusinessCard = multer({ storage: enquiryStorage }).single("businessCard");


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

// all editable enquiry columns
const ENQUIRY_FIELDS = [
    "customerType", "company", "branch", "contactName", "designation", "phone",  // ← was "mobile"
    "landline", "email", "address",
    "enquiryNo", "enquiryDate", "responseCutoffDate", "applicableTo",
    "enquiryProspect", "salesContact", "quotationSent", "template",
    "shipmentType", "placeOfReceipt", "originPort", "destinationPort", "placeOfDelivery",
    "noOfContainer", "packageDetails", "containers",                             // ← new
    "cargoType", "dgCargo", "noOfPackages", "packageType", "shipmentTerm",
    "wtUnit", "netWt", "grossWt", "volume", "chargeWt",                          // ← added volume
    "invoiceValue", "invoiceCurrency", "pickupLocation", "deliveryLocation",
    "description", "remarks",
];


const generateEnquiryNo = async () => {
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
    return `LOGISTICS-ENQ-${String(next).padStart(5, "0")}`;
};


// ─── Enquiries ────────────────────────────────────────────────────────────────

// POST enquiry/getEnquiries
const getEnquiries = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "enquiry")) return res.status(403).json({ status: 0, message: "Access denied" });

        const {
            limit = 10, offset = 0,
            enquiryNo, company, contactName, shipmentType, originPort, destinationPort,
            enquiryProspect, quotationSent, template, status,
            dateFrom, dateTo, orderBy = "id", sortingOrder = "DESC",
        } = req.body || {};

        const where = {};
        if (status !== null && status !== undefined && status !== "null") {
            where.status = Number(status);
        } else {
            where.status = { [Op.in]: [0, 1, 3] };
        }

        if (enquiryNo?.trim())       where.enquiryNo       = { [Op.like]: `%${enquiryNo.trim()}%` };
        if (company?.trim())         where.company         = { [Op.like]: `%${company.trim()}%` };
        if (contactName?.trim())     where.contactName     = { [Op.like]: `%${contactName.trim()}%` };
        if (shipmentType)            where.shipmentType    = shipmentType;
        if (originPort?.trim())      where.originPort      = { [Op.like]: `%${originPort.trim()}%` };
        if (destinationPort?.trim()) where.destinationPort = { [Op.like]: `%${destinationPort.trim()}%` };
        if (enquiryProspect)         where.enquiryProspect = enquiryProspect;
        if (quotationSent)           where.quotationSent   = quotationSent;
        if (template)                where.template        = template;

        if (dateFrom || dateTo) {
            where.createdAt = {};
            if (dateFrom) where.createdAt[Op.gte] = new Date(`${dateFrom}T00:00:00`);
            if (dateTo)   where.createdAt[Op.lte] = new Date(`${dateTo}T23:59:59`);
        }

        const safeOrder = ENQUIRY_FIELDS.includes(orderBy) || orderBy === "id" ? orderBy : "id";
        const safeDir   = String(sortingOrder).toUpperCase() === "ASC" ? "ASC" : "DESC";

        const { rows, count } = await EnquiryModel.findAndCountAll({
            where,
            order:  [[safeOrder, safeDir]],
            limit:  parseInt(limit)  || 10,
            offset: parseInt(offset) || 0,
        });

        // log VIEW (plain list) or SEARCH (filters applied)
        const filters = {};
        ["enquiryNo","company","contactName","shipmentType","originPort","destinationPort",
         "enquiryProspect","quotationSent","template","dateFrom","dateTo","status"]
            .forEach((k) => { if (req.body?.[k]) filters[k] = req.body[k]; });
        const hasFilters = Object.keys(filters).length > 0;
        logActivity(req, me, {
            module: "ENQUIRY",
            action: hasFilters ? "SEARCH" : "VIEW",
            description: hasFilters
                ? `Searched enquiries (${Object.entries(filters).map(([k, v]) => `${k}: ${v}`).join(", ")})`
                : "Viewed enquiry listing",
            meta: hasFilters ? filters : null,
        });

        return res.json({ status: 1, message: "Enquiries fetched successfully", count, data: rows });
    } catch (err) {
        console.error("getEnquiries:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST enquiry/create
const createEnquiry = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "enquiry")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.company?.trim()) return res.status(400).json({ status: 0, message: "Company is required" });

        const data = { created_by_id: me.id, status: b.status !== undefined ? Number(b.status) : 1 };
        ENQUIRY_FIELDS.forEach((f) => {
            if (b[f] !== undefined) data[f] = f === "dgCargo" ? Boolean(b[f]) : (b[f] || null);
        });

        // always auto-generate — ignore any enquiryNo sent from the client
        data.enquiryNo = await generateEnquiryNo();

        const created = await EnquiryModel.create(data);

        logActivity(req, me, {
            module: "ENQUIRY", action: "CREATE", recordId: created.id,
            description: `Created enquiry '${created.enquiryNo}' — ${created.company}`,
        });

        return res.json({ status: 1, message: "Enquiry created successfully", data: created });
    } catch (err) {
        console.error("createEnquiry:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST enquiry/update  (also soft delete with { id, status: 2 })
const updateEnquiry = async (req, res) => {

        console.log("model attrs:", Object.keys(EnquiryModel.rawAttributes).filter(k => /container|volume|packageDetails/i.test(k)));

        
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "enquiry")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Enquiry id required" });

        const enquiry = await EnquiryModel.findByPk(b.id);
        if (!enquiry) return res.status(400).json({ status: 0, message: "Enquiry not found" });

        const data = { updated_by_id: me.id };
        ENQUIRY_FIELDS.forEach((f) => {
            if (f === "enquiryNo") return;                 // never change the number on update
            if (b[f] !== undefined) data[f] = f === "dgCargo" ? Boolean(b[f]) : b[f];
        });

        // keep noOfContainer in sync with containers
if (Array.isArray(b.containers)) {
    data.containers = b.containers;
    data.noOfContainer = b.containers
        .filter((c) => c.noOfContainer && c.containerType)
        .map((c) => `${c.noOfContainer}*${c.containerType}`)
        .join(", ");
}


console.log(ENQUIRY_FIELDS.includes("noOfContainer"), ENQUIRY_FIELDS.includes("containers"));
console.log(Object.keys(EnquiryModel.rawAttributes).filter(k => /container/i.test(k)));



        if (b.status !== undefined) data.status = Number(b.status);

        await enquiry.update(data);

        const isDelete = Number(b.status) === 2;
        logActivity(req, me, {
            module: "ENQUIRY",
            action: isDelete ? "DELETE" : "UPDATE",
            recordId: enquiry.id,
            description: isDelete
                ? `Deleted enquiry '${enquiry.enquiryNo}' (moved to recycle bin)`
                : `Updated enquiry '${enquiry.enquiryNo}' — ${enquiry.company}`,
            meta: { changedFields: Object.keys(data).filter((k) => k !== "updated_by_id") },
        });

        return res.json({ status: 1, message: "Enquiry updated successfully", data: enquiry });
    } catch (err) {
        console.error("updateEnquiry:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST enquiry/bulkUpdate  { ids: [], status: 2 }
const bulkUpdateEnquiries = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "enquiry")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { ids, status } = req.body || {};
        if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ status: 0, message: "ids array required" });
        if (status === undefined) return res.status(400).json({ status: 0, message: "status required" });

        const [affected] = await EnquiryModel.update(
            { status: Number(status), updated_by_id: me.id },
            { where: { id: { [Op.in]: ids } } }
        );

        logActivity(req, me, {
            module: "ENQUIRY",
            action: Number(status) === 2 ? "DELETE" : "UPDATE",
            description: `Bulk ${Number(status) === 2 ? "deleted" : "updated"} ${affected} enquiry(s)`,
            meta: { ids, status: Number(status) },
        });

        return res.json({ status: 1, message: `${affected} enquiry(s) updated`, affected });
    } catch (err) {
        console.error("bulkUpdateEnquiries:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST enquiry/uploadBusinessCard  (FormData: enquiryId, businessCard)
const uploadEnquiryBusinessCard = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        uploadBusinessCard(req, res, async (uploadErr) => {
            try {
                if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });
                const { enquiryId } = req.body || {};
                if (!enquiryId) return res.status(400).json({ status: 0, message: "enquiryId required" });
                if (!req.file)  return res.status(400).json({ status: 0, message: "No file uploaded" });

                const enquiry = await EnquiryModel.findByPk(enquiryId);
                if (!enquiry) return res.status(400).json({ status: 0, message: "Enquiry not found" });

                await enquiry.update({ businessCard: req.file.filename, updated_by_id: me.id });

                logActivity(req, me, {
                    module: "ENQUIRY", action: "UPLOAD", recordId: enquiry.id,
                    description: `Uploaded business card for enquiry '${enquiry.enquiryNo}'`,
                    meta: { filename: req.file.filename },
                });

                return res.json({ status: 1, message: "Business card uploaded successfully", data: enquiry });
            } catch (e) {
                console.error("uploadEnquiryBusinessCard (inner):", e);
                return res.status(500).json({ status: 0, message: "Server error", error: e.message });
            }
        });
    } catch (err) {
        console.error("uploadEnquiryBusinessCard:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Follow-ups (Progress Updates) ────────────────────────────────────────────

const getUpdates = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { enquiryId } = req.body || {};
        if (!enquiryId) return res.status(400).json({ status: 0, message: "enquiryId required" });

        const rows = await EnquiryFollowupModel.findAll({
            where:   { enquiryId, status: 1 },
            order:   [["id", "DESC"]],
            include: [{ model: EmployeeModel, as: "createdBy", attributes: ["id", "firstname", "lastname", "email"] }],
        });
        const data = rows.map((r) => {
            const j = r.toJSON();
            const emp = j.createdBy;
            j.createdBy = emp ? `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || emp.email : "-";
            return j;
        });

        logActivity(req, me, {
            module: "ENQUIRY", action: "OPEN", recordId: Number(enquiryId),
            description: `Opened enquiry #${enquiryId} (progress updates)`,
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
        if (!b.enquiryId)     return res.status(400).json({ status: 0, message: "enquiryId required" });
        if (!b.followType)    return res.status(400).json({ status: 0, message: "Follow Type required" });
        if (!b.contactPerson) return res.status(400).json({ status: 0, message: "Contact Person required" });
        if (!b.visitDate)     return res.status(400).json({ status: 0, message: "Visit Date required" });
        if (!b.callActivity)  return res.status(400).json({ status: 0, message: "Call Activity required" });

        const created = await EnquiryFollowupModel.create({
            enquiryId:        b.enquiryId,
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
            module: "ENQUIRY_FOLLOWUP", action: "CREATE", recordId: created.id,
            description: `Added ${b.followType} follow-up on enquiry #${b.enquiryId}`,
            meta: { enquiryId: b.enquiryId, followType: b.followType, contactPerson: b.contactPerson },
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

        const row = await EnquiryFollowupModel.findByPk(b.id);
        if (!row) return res.status(400).json({ status: 0, message: "Follow-up not found" });

        const fields = ["followType", "contactPerson", "visitDate", "nextFollowupDate",
                        "inTime", "outTime", "callActivity", "nextAction"];
        const data = {};
        fields.forEach((f) => { if (b[f] !== undefined) data[f] = b[f]; });
        await row.update(data);

        logActivity(req, me, {
            module: "ENQUIRY_FOLLOWUP", action: "UPDATE", recordId: row.id,
            description: `Updated follow-up #${row.id} on enquiry #${row.enquiryId}`,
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
        const { enquiryId } = req.body || {};
        if (!enquiryId) return res.status(400).json({ status: 0, message: "enquiryId required" });

        const data = await EnquiryAttachmentModel.findAll({
            where: { enquiryId, status: 1 }, order: [["id", "DESC"]],
        });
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
                const { enquiryId } = req.body || {};
                if (!enquiryId) return res.status(400).json({ status: 0, message: "enquiryId required" });
                if (!req.file)  return res.status(400).json({ status: 0, message: "No file uploaded" });

                const created = await EnquiryAttachmentModel.create({
                    enquiryId,
                    filename:      req.file.filename,
                    originalName:  req.file.originalname,
                    created_by_id: me.id,
                });

                logActivity(req, me, {
                    module: "ENQUIRY_ATTACHMENT", action: "UPLOAD", recordId: created.id,
                    description: `Uploaded attachment '${req.file.originalname}' to enquiry #${enquiryId}`,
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

        const row = await EnquiryAttachmentModel.findByPk(id);
        if (!row) return res.status(400).json({ status: 0, message: "Attachment not found" });
        await row.update({ status: 2 });

        logActivity(req, me, {
            module: "ENQUIRY_ATTACHMENT", action: "DELETE", recordId: row.id,
            description: `Deleted attachment '${row.originalName || row.filename}' from enquiry #${row.enquiryId}`,
        });

        return res.json({ status: 1, message: "Attachment deleted successfully" });
    } catch (err) {
        console.error("deleteAttachment:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// POST get-lead   { company } | { email } | { mobile }
const getLead = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const company = (req.body.company || "").trim();
        const email   = (req.body.email   || "").trim();
        const mobile  = (req.body.mobile  || "").trim();
        if (!company && !email && !mobile) return res.json({ status: 0, data: null });

        const where = { status: { [Op.in]: [0, 1, 3] } };
        if (company) where.companyName = { [Op.like]: `%${company}%` };
        if (email)   where.email   = email;
        if (mobile)  where.mobile  = mobile;

        // match the most recent existing enquiry for this customer
        const found = await LeadModel.findOne({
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
    getEnquiries,
    createEnquiry,
    updateEnquiry,
    bulkUpdateEnquiries,
    uploadEnquiryBusinessCard,

    getUpdates,
    addFollowUp,
    updateFollowUp,

    getAttachments,
    uploadAttachment,
    deleteAttachment,

    getLead

};