"use strict";

const Sequelize = require("sequelize");
const env       = require("dotenv");
const multer    = require("multer");
const path      = require("path");
const fs        = require("fs");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const { logActivity, getRecordHistory } = require("./activityLog.controller");

const Op               = Sequelize.Op;
const ExpBookingModel  = MODELS.expBooking;
const QuotationModel   = MODELS.quotation;
const ActivityLogModel = MODELS.activityLog;
const EmployeeModel    = MODELS.employee;


// ─── Field map ────────────────────────────────────────────────────────────────

// real columns the form can write (searchable / shown in the list)
const COLUMNS = [
    "quotationId", "bookingRef", "bookingDate", "indentNo", "invoiceNo", "sbNo", "beNo",
    "hblHawbNo", "mblMawbNo", "linerBkNo", "linerBkgDate", "companyType", "shipmentType", "template", "bookingStatus",
    "shipper", "shipperBranch", "shipperRef", "consignee", "consigneeBranch", "consigneeRef",
    "forwarder", "forwarderRef", "liner", "linerBranch", "notifyParty", "customHouseAgent",
    "customHouseAgentRef", "transporter", "transporterRef", "overseasAgent", "overseasAgentRef",
    "containerFreightStation", "bookingParty", "salesContact", "customerCare",
    "vesselName", "voyageNo", "vesselCutOffDate",
    "placeOfReceipt", "placeOfDelivery", "originPort", "destinationPort", "preCarriageBy",
    "noOfPackages", "packageType", "cargoType", "grossWt", "netWt", "wtUnit", "volumeCbm",
    "natureOfContract", "cargoReceivedDate", "noOfContainer", "commodity", "remarks",
    "ataDate", "atdDate",
    "cancelReason", "cancelledAt", "cancelledBy", "chaCompleted", "chaCompletedAt", "chaCompletedBy",
];
const DATE_COLUMNS = ["bookingDate", "linerBkgDate", "cargoReceivedDate", "ataDate", "atdDate", "cancelledAt", "chaCompletedAt"];

// tab grids → JSON array columns
const GRIDS = [
    "invoices", "shippingBills", "containers", "packageLines", "transports", "transShipments",
    "internalDocs", "customerDocs", "purchaseBills", "vouchers", "invoiceMandatoryTypes",
];

// never copied from the request into `details`
const SYSTEM_KEYS = new Set([
    "id", "bookingNo", "status", "createdAt", "updatedAt", "created_by_id", "updated_by_id",
    "createdBy", "updatedBy", "quotation", "details", "chargeSets", "sellingCharges", "purchaseCharges",
    "history", "emails", ...COLUMNS, ...GRIDS,
]);

const EMPTY_CHARGE_SETS = () => ({
    FFR: { SELLING: [], PURCHASE: [], PROVISIONAL: [] },
    CHA: { SELLING: [], PURCHASE: [], PROVISIONAL: [] },
});

// fields shown in the list (keeps the list response small)
const LIST_ATTRIBUTES = [
    "id", "bookingNo", "bookingRef", "bookingDate", "shipmentType", "bookingStatus",
    "shipper", "consignee", "invoiceNo", "originPort", "destinationPort", "chaCompleted",
    "status", "createdAt", "updatedAt",
];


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

// JSON columns come back as strings on MariaDB → parse defensively
const parseAny = (raw, fallback) => {
    if (raw === null || raw === undefined || raw === "") return fallback;
    if (typeof raw === "string") { try { return JSON.parse(raw); } catch { return fallback; } }
    return raw;
};
const parseArr = (raw) => { const v = parseAny(raw, []); return Array.isArray(v) ? v : []; };
const parseObj = (raw) => { const v = parseAny(raw, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };

const clean = (field, v) => {
    if (typeof v === "string") v = v.trim();
    if (v === "" || v === undefined) return null;
    if (DATE_COLUMNS.includes(field) && isNaN(new Date(v).getTime())) return null;
    if (field === "chaCompleted") return v === true || v === 1 || v === "1" || v === "true";
    if (field === "quotationId") return Number(v) || null;
    return v;
};

// strip browser-only things (File objects, temp keys) from grid rows before saving
const stripRow = (row) => {
    if (!row || typeof row !== "object") return row;
    const out = {};
    Object.keys(row).forEach((k) => {
        if (k === "fileData" || k.startsWith("_")) return;
        out[k] = row[k];
    });
    return out;
};

const uniqJoin = (list) => [...new Set(list.map((x) => `${x ?? ""}`.trim()).filter(Boolean))].join(", ") || null;

/** request body → { columns, details, grids } */
const buildData = (b, existing = null) => {
    const data = {};

    COLUMNS.forEach((f) => { if (b[f] !== undefined) data[f] = clean(f, b[f]); });
    GRIDS.forEach((g) => { if (b[g] !== undefined) data[g] = parseArr(b[g]).map(stripRow); });

    if (b.chargeSets !== undefined) {
        const cs = parseObj(b.chargeSets), base = EMPTY_CHARGE_SETS();
        ["FFR", "CHA"].forEach((p) => ["SELLING", "PURCHASE", "PROVISIONAL"].forEach((t) => {
            base[p][t] = parseArr(cs?.[p]?.[t]).map(stripRow);
        }));
        data.chargeSets      = base;
        data.sellingCharges  = base.FFR.SELLING;     // older readers
        data.purchaseCharges = base.FFR.PURCHASE;
    }

    // every other form field → details (merged over what is already stored)
    const details = { ...(existing ? parseObj(existing.details) : {}) };
    let touched = false;
    Object.keys(b).forEach((k) => {
        if (SYSTEM_KEYS.has(k)) return;
        const v = b[k];
        if (typeof v === "function") return;
        details[k] = v;
        touched = true;
    });
    if (touched || !existing) data.details = details;

    // searchable numbers derived from the tabs
    if (data.invoices)      data.invoiceNo = uniqJoin(data.invoices.map((x) => x.invNo)) || data.invoiceNo || null;
    if (data.shippingBills) data.sbNo      = uniqJoin(data.shippingBills.map((x) => x.sbNo));
    if (details.hblNo !== undefined && b.hblHawbNo === undefined) data.hblHawbNo = clean("hblHawbNo", details.hblNo);
    if (details.mblNo !== undefined && b.mblMawbNo === undefined) data.mblMawbNo = clean("mblMawbNo", details.mblNo);

    return data;
};

/** DB row → the flat object the Angular form expects */
const toClient = (row) => {
    const j = row.toJSON ? row.toJSON() : row;
    const out = { ...parseObj(j.details) };
    Object.keys(j).forEach((k) => { if (k !== "details") out[k] = j[k]; });
    GRIDS.forEach((g) => { out[g] = parseArr(j[g]); });

    let cs = parseObj(j.chargeSets);
    if (!cs.FFR && !cs.CHA) {                           // rows saved before chargeSets existed
        cs = EMPTY_CHARGE_SETS();
        cs.FFR.SELLING  = parseArr(j.sellingCharges);
        cs.FFR.PURCHASE = parseArr(j.purchaseCharges);
    }
    out.chargeSets = cs;
    delete out.sellingCharges; delete out.purchaseCharges;
    out.chaCompleted = !!j.chaCompleted;
    return out;
};

// The booking number is given only once the booking is CONFIRMED (or closed) — a draft has none yet.
const NUMBERED_STATUSES = ["CONFIRMED", "CLOSED"];
const needsNumber = (status) => NUMBERED_STATUSES.includes(`${status || ""}`.toUpperCase());
/** booking no for messages / history: the number, or "draft #12" before it has one */
const noOf = (row) => row.bookingNo || `draft #${row.id}`;

const generateBookingNo = async () => {
    // numbers are given on confirmation (not in id order) → take the highest number, not the newest row
    const last = await ExpBookingModel.findOne({
        where:      { bookingNo: { [Op.like]: "LOGISTICS-EXP-%" } },
        order:      [["bookingNo", "DESC"]],
        attributes: ["bookingNo"],
    });
    let next = 1;
    if (last?.bookingNo) {
        const n = parseInt(last.bookingNo.split("-").pop(), 10);
        if (!isNaN(n)) next = n + 1;
    }
    return `LOGISTICS-EXP-${String(next).padStart(5, "0")}`;
};

const requireMain = (v) => {
    const miss = [];
    if (!`${v.bookingParty ?? ""}`.trim())    miss.push("Booking Party");
    if (!`${v.originPort ?? ""}`.trim())      miss.push("Origin Port");
    if (!`${v.destinationPort ?? ""}`.trim()) miss.push("Destination Port");
    if (!`${v.shipper ?? ""}`.trim())         miss.push("Shipper");
    if (!`${v.consignee ?? ""}`.trim())       miss.push("Consignee");
    return miss.length ? `${miss.join(", ")} ${miss.length > 1 ? "are" : "is"} required` : null;
};

const label = (k) => k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

const asText = (v) => {
    if (v === null || v === undefined || v === "") return "";
    if (v instanceof Date) return v.toISOString();
    if (typeof v === "object") return JSON.stringify(v);
    return `${v}`;
};

const NO_DIFF = new Set(["id", "bookingNo", "createdAt", "updatedAt", "created_by_id", "updated_by_id", "status"]);

/** field-level changes between two toClient() snapshots, for the History tab */
const diffChanges = (before, after) => {
    const changes = [];
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    keys.forEach((k) => {
        if (NO_DIFF.has(k)) return;
        const o = before[k], n = after[k];
        if (GRIDS.includes(k) || k === "chargeSets") {
            if (JSON.stringify(o ?? null) === JSON.stringify(n ?? null)) return;
            const cnt = (v) => Array.isArray(v) ? `${v.length} row(s)` : (v ? "set" : "");
            const val = k === "chargeSets"
                ? (v) => `${["FFR", "CHA"].reduce((t, p) => t + ["SELLING", "PURCHASE", "PROVISIONAL"].reduce((u, x) => u + ((v?.[p]?.[x] || []).length), 0), 0)} charge line(s)`
                : cnt;
            changes.push({ field: label(k), oldValue: val(o), newValue: val(n) + (val(o) === val(n) ? " (edited)" : "") });
            return;
        }
        const ot = asText(o), nt = asText(n);
        if (ot === nt) return;
        if ((ot === "" || ot === "false") && (nt === "" || nt === "false")) return;
        changes.push({ field: label(k), oldValue: ot.slice(0, 300), newValue: nt.slice(0, 300) });
    });
    return changes;
};


// ─── Bookings ─────────────────────────────────────────────────────────────────

// POST expBooking/getBookings
const getBookings = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const {
            limit = 10, offset = 0, q,
            bookingNo, bookingRef, invoiceNo, linerBkNo, cntrNo, shipmentType, indentNo,
            shipperRef, consigneeRef, sbNo, beNo, hblHawbNo, mblMawbNo,
            placeOfReceipt, placeOfDelivery, companyType, template, status, bookingStatus,
            dateFrom, dateTo, ataFrom, ataTo, atdFrom, atdTo,
            orderBy = "id", sortingOrder = "DESC",
        } = req.body || {};

        const where = {};
        if (status !== null && status !== undefined && status !== "null" && status !== "") where.status = Number(status);
        else where.status = { [Op.in]: [0, 1] };

        const like = (v) => ({ [Op.like]: `%${`${v}`.trim()}%` });
        const text = { bookingNo, bookingRef, invoiceNo, linerBkNo, indentNo, shipperRef, consigneeRef,
                       sbNo, beNo, hblHawbNo, mblMawbNo, placeOfReceipt, placeOfDelivery };
        Object.entries(text).forEach(([k, v]) => { if (`${v ?? ""}`.trim()) where[k] = like(v); });
        // one box searching several fields (Ref Booking picker)
        if (`${q ?? ""}`.trim()) {
            where[Op.or] = ["bookingNo", "bookingRef", "shipper", "consignee", "invoiceNo", "linerBkNo"].map((k) => ({ [k]: like(q) }));
        }
        if (shipmentType)  where.shipmentType  = shipmentType;
        if (companyType)   where.companyType   = companyType;
        if (template)      where.template      = template;
        if (bookingStatus) where.bookingStatus = bookingStatus;

        // container number lives inside the containers JSON
        if (`${cntrNo ?? ""}`.trim()) where[Op.and] = [Sequelize.where(Sequelize.cast(Sequelize.col("containers"), "CHAR"), { [Op.like]: `%${cntrNo.trim()}%` })];

        const range = (col, from, to) => {
            if (!from && !to) return;
            where[col] = {};
            if (from) where[col][Op.gte] = from;
            if (to)   where[col][Op.lte] = to;
        };
        range("bookingDate", dateFrom, dateTo);
        range("ataDate", ataFrom, ataTo);
        range("atdDate", atdFrom, atdTo);

        const safeOrder = [...LIST_ATTRIBUTES].includes(orderBy) ? orderBy : "id";
        const dir = `${sortingOrder}`.toUpperCase() === "ASC" ? "ASC" : "DESC";

        const { count, rows } = await ExpBookingModel.findAndCountAll({
            where,
            attributes: LIST_ATTRIBUTES,
            // bookings still without a number (not confirmed yet) come first
            order:  [[Sequelize.literal("(bookingNo IS NULL)"), "DESC"], [safeOrder, dir]],
            limit:  Math.min(parseInt(limit, 10) || 10, 200),
            offset: parseInt(offset, 10) || 0,
        });

        return res.json({ status: 1, message: "Bookings fetched successfully", count, data: rows });
    } catch (err) {
        console.error("getBookings:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBooking/getBooking  { id }  → full record for the edit modal
const getBooking = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { id } = req.body || {};
        if (!id) return res.status(400).json({ status: 0, message: "id required" });

        const row = await ExpBookingModel.findByPk(id);
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found" });

        return res.json({ status: 1, message: "Booking fetched successfully", data: toClient(row) });
    } catch (err) {
        console.error("getBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBooking/create
const createBooking = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        const missing = requireMain(b);
        if (missing) return res.status(400).json({ status: 0, message: missing });

        const data = buildData(b);
        data.created_by_id = me.id;
        data.status = b.status !== undefined && b.status !== null && b.status !== "" ? Number(b.status) : 1;
        if (!data.bookingDate)   data.bookingDate   = new Date().toISOString().slice(0, 10);
        if (!data.bookingStatus) data.bookingStatus = "DRAFT";
        if (!data.chargeSets)    data.chargeSets    = EMPTY_CHARGE_SETS();

        // booking number (only when saved as CONFIRMED): retry if two users confirm at the same moment
        const numbered = needsNumber(data.bookingStatus);
        let created = null;
        for (let attempt = 0; attempt < 3 && !created; attempt++) {
            data.bookingNo = numbered ? await generateBookingNo() : null;
            try {
                created = await ExpBookingModel.create(data);
            } catch (e) {
                if (e?.name !== "SequelizeUniqueConstraintError") throw e;
            }
        }
        if (!created) return res.status(409).json({ status: 0, message: "Could not generate a booking number, please retry" });

        await logActivity(req, me, {
            module: "EXP_BOOKING", action: "CREATE", recordId: created.id,
            description: `Created export booking '${noOf(created)}' — ${created.shipper}`,
        });

        return res.json({ status: 1, message: "Booking created successfully", data: toClient(created) });
    } catch (err) {
        console.error("createBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBooking/update  { id, ...fields }   ({ id, status: 2 } = move to recycle bin)
const updateBooking = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Booking id required" });

        const row = await ExpBookingModel.findByPk(b.id);
        if (!row) return res.status(404).json({ status: 0, message: "Booking not found" });

        const keys = Object.keys(b).filter((k) => k !== "id");
        const statusOnly = keys.length === 1 && keys[0] === "status";

        if (statusOnly) {
            await row.update({ status: Number(b.status), updated_by_id: me.id });
            const isDelete = Number(b.status) === 2;
            await logActivity(req, me, {
                module: "EXP_BOOKING", action: isDelete ? "DELETE" : "UPDATE", recordId: row.id,
                description: `${isDelete ? "Deleted" : "Updated status of"} export booking '${noOf(row)}'`,
            });
            return res.json({ status: 1, message: isDelete ? "Booking deleted successfully" : "Booking updated successfully" });
        }

        const before = toClient(row);
        const merged = { ...before, ...b };
        const missing = requireMain(merged);
        if (missing) return res.status(400).json({ status: 0, message: missing });

        const data = buildData(b, row);
        data.updated_by_id = me.id;
        if (b.status !== undefined && b.status !== null && b.status !== "") data.status = Number(b.status);

        // first time CONFIRMED → give the booking its number (retry if two users confirm at once)
        const giveNo = !row.bookingNo && needsNumber(data.bookingStatus ?? row.bookingStatus);
        for (let attempt = 0; ; attempt++) {
            if (giveNo) data.bookingNo = await generateBookingNo();
            try { await row.update(data); break; }
            catch (e) { if (!giveNo || e?.name !== "SequelizeUniqueConstraintError" || attempt >= 2) throw e; }
        }
        await row.reload();
        const after = toClient(row);
        const changes = diffChanges(before, after);

        let action = "UPDATE", text = giveNo ? `Confirmed export booking — number ${row.bookingNo} given` : `Updated export booking '${noOf(row)}'`;
        if (after.bookingStatus === "CANCELLED" && before.bookingStatus !== "CANCELLED") { action = "CANCEL"; text = `Cancelled export booking '${noOf(row)}'`; }
        else if (after.chaCompleted && !before.chaCompleted) { action = "CHA_COMPLETED"; text = `CHA operation completed for '${noOf(row)}'`; }

        await logActivity(req, me, {
            module: "EXP_BOOKING", action, recordId: row.id, description: text,
            meta: changes.length ? { changes } : null,
        });

        return res.json({ status: 1, message: "Booking updated successfully", data: after });
    } catch (err) {
        console.error("updateBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBooking/bulkUpdate  { ids: [], status: 2 }
const bulkUpdateBookings = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { ids, status } = req.body || {};
        if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ status: 0, message: "ids array required" });
        if (status === undefined) return res.status(400).json({ status: 0, message: "status required" });

        const [affected] = await ExpBookingModel.update(
            { status: Number(status), updated_by_id: me.id },
            { where: { id: { [Op.in]: ids } } }
        );

        await logActivity(req, me, {
            module: "EXP_BOOKING",
            action: Number(status) === 2 ? "DELETE" : "UPDATE",
            description: `Bulk ${Number(status) === 2 ? "deleted" : "updated"} ${affected} booking(s)`,
            meta: { ids, status: Number(status) },
        });

        return res.json({ status: 1, message: `${affected} booking(s) updated`, affected });
    } catch (err) {
        console.error("bulkUpdateBookings:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBooking/getHistory  { id }  → rows for the History tab
const getHistory = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { id } = req.body || {};
        if (!id) return res.status(400).json({ status: 0, message: "id required" });

        // created / opened / updated / printed … by whom and when
        const rows = await getRecordHistory("EXP_BOOKING", id);

        return res.json({ status: 1, message: "History fetched successfully", data: rows });
    } catch (err) {
        console.error("getHistory:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── File uploads (Internal / Customer docs, Purchase bill attachments) ─────

const uploadDir = path.join(process.cwd(), "public", "exp_booking");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt", ".zip", ".eml", ".msg"];

const uploadSingle = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, uploadDir),
        filename: (req, file, cb) => {
            const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
            cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safe}`);
        },
    }),
    limits: { fileSize: 20 * 1024 * 1024 },   // 20 MB
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        if (!ALLOWED_EXT.includes(ext)) return cb(new Error(`File type ${ext || "(none)"} is not allowed`));
        cb(null, true);
    },
}).single("file");

// POST expBooking/uploadFile  (FormData: file, bookingId?, category?)
// returns the stored file info; the booking JSON keeps { fileName, filePath } on save
const uploadFile = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        uploadSingle(req, res, (uploadErr) => {
            if (uploadErr) {
                const msg = uploadErr.code === "LIMIT_FILE_SIZE" ? "File is larger than 20 MB" : (uploadErr.message || "Upload error");
                return res.status(400).json({ status: 0, message: msg });
            }
            if (!req.file) return res.status(400).json({ status: 0, message: "No file uploaded" });

            const { bookingId, category } = req.body || {};
            logActivity(req, me, {
                module: "EXP_BOOKING", action: "UPLOAD", recordId: bookingId ? Number(bookingId) : null,
                description: `Uploaded ${category ? category.toLowerCase() + " " : ""}file '${req.file.originalname}'`,
                meta: { filename: req.file.filename },
            });

            return res.json({
                status: 1, message: "File uploaded successfully",
                data: {
                    fileName:     req.file.originalname,
                    storedName:   req.file.filename,
                    filePath:     `public/exp_booking/${req.file.filename}`,   // relative to the API base (…/n1/)
                    size:         req.file.size,
                    uploadedBy:   `${me.firstname || ""} ${me.lastname || ""}`.trim() || me.email,
                    uploadedAt:   new Date(),
                },
            });
        });
    } catch (err) {
        console.error("uploadFile:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Rates from quotation ─────────────────────────────────────────────────────

// POST expBooking/getRatesFromQuotation  { quotationId }
const getRatesFromQuotation = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { quotationId } = req.body || {};
        if (!quotationId) return res.status(400).json({ status: 0, message: "quotationId required" });

        const q = await QuotationModel.findByPk(quotationId);
        if (!q) return res.status(400).json({ status: 0, message: "Quotation not found" });

        const src = Array.isArray(q.charges) ? q.charges : [];
        const sellingCharges = src.map((c) => ({
            chargeType:   c.chargeHead || c.chargeType || "",
            currency:     q.invoiceCurrency || "USD",
            exchangeRate: "1",
            ratePerUnit:  c.amount || "",
            unit:         c.basis || "",
            noOfUnits:    "1",
            netAmt:       c.amount || "",
            taxPct:       "0",
            taxTotal:     "0",
            total:        c.amount || "",
            payableBy:    "S",
            billStatus:   "DRAFT_BILL",
        }));

        return res.json({
            status: 1,
            message: "Rates fetched from quotation",
            data: {
                sellingCharges,
                header: {
                    quotationId:      q.id,
                    shipmentType:     q.shipmentType,
                    originPort:       q.originPort,
                    destinationPort:  q.destinationPort,
                    placeOfReceipt:   q.placeOfReceipt,
                    placeOfDelivery:  q.placeOfDelivery,
                    cargoType:        q.cargoType,
                    grossWt:          q.grossWt,
                    netWt:            q.netWt,
                    salesContact:     q.salesContact,
                    natureOfContract: q.shipmentTerm,
                },
            },
        });
    } catch (err) {
        console.error("getRatesFromQuotation:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Airway Bills (Export → Airway Bill) ─────────────────────────────────────
//   An AWB is not a separate record: it is the Airway Bill tab of an air booking (HAWB = hblNo, MAWB = mblNo)
//   plus a few AWB-only fields kept in the booking's details. This page lists every air booking and edits those fields.

const AIR_WHERE = { [Op.or]: [{ shipmentType: { [Op.like]: "%AIR%" } }] };

/** fields the Airway Bill page may change (anything else on the booking stays as it is) */
const AWB_FIELDS = [
    "awbStatus", "awbType", "hblNo", "hblDate", "mblNo", "mblDate", "coloaderAwbNo", "coloaderAwbDate", "tariffAmount",
    "flightNo", "departureDate", "flightArrival", "airCargoCutOff",
    "noOfPackages", "packageType", "grossWt", "wtUnit", "volumeCbm", "dimension", "freightPaymentMode",
    "goodsDescription", "marksAndNos", "dgCargo",
    "awbShipperAddress", "awbConsigneeAddress", "awbHandlingInfo", "awbRateClass", "awbRatePerKg",
    "awbDeclaredCarriage", "awbDeclaredCustoms", "awbIssuedAt", "awbRemarks",
];

// POST expBooking/getAirwayBills  { hawbNo, mawbNo, bookingNo, shipper, consignee, flightNo, awbStatus, dateFrom, dateTo, q }
const getAirwayBills = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-airway-bill") && !hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const f = req.body || {};
        const like = (v) => ({ [Op.like]: `%${`${v}`.trim()}%` });
        const where = { status: { [Op.in]: [0, 1] }, ...AIR_WHERE };
        if (`${f.hawbNo ?? ""}`.trim())    where.hblHawbNo = like(f.hawbNo);
        if (`${f.mawbNo ?? ""}`.trim())    where.mblMawbNo = like(f.mawbNo);
        if (`${f.bookingNo ?? ""}`.trim()) where.bookingNo = like(f.bookingNo);
        if (`${f.shipper ?? ""}`.trim())   where.shipper   = like(f.shipper);
        if (`${f.consignee ?? ""}`.trim()) where.consignee = like(f.consignee);
        if (f.id) where.id = Number(f.id);

        const rows = await ExpBookingModel.findAll({ where, order: [["id", "DESC"]], limit: 1000 });
        const has = (v, q) => `${v ?? ""}`.toUpperCase().includes(`${q}`.trim().toUpperCase());
        const out = [];
        rows.forEach((r) => {
            const c = toClient(r);
            if (c.bookingStatus === "CANCELLED" && !f.id) return;
            const day = `${c.departureDate || ""}`.slice(0, 10);
            if (`${f.flightNo ?? ""}`.trim() && !has(c.flightNo, f.flightNo)) return;
            if (f.awbStatus && (c.awbStatus || "DRAFT") !== f.awbStatus) return;
            if (f.dateFrom && (!day || day < f.dateFrom)) return;
            if (f.dateTo && (!day || day > f.dateTo)) return;
            if (`${f.q ?? ""}`.trim() && ![c.hblNo, c.mblNo, c.bookingNo, c.shipper, c.consignee, c.flightNo].some((v) => has(v, f.q))) return;
            out.push(c);
        });
        return res.json({ status: 1, message: "Airway bills fetched", count: out.length, data: out });
    } catch (err) {
        console.error("getAirwayBills:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBooking/updateAirwayBill  { id, ...AWB_FIELDS }  — saves only the airway-bill fields of an air booking
const updateAirwayBill = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "exp-airway-bill") && !hasPermission(me, "exp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        const row = b.id ? await ExpBookingModel.findByPk(b.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found" });
        if (!`${row.shipmentType || ""}`.toUpperCase().includes("AIR")) return res.status(400).json({ status: 0, message: "Airway bills are for air bookings" });

        const body = {};
        AWB_FIELDS.forEach((k) => { if (b[k] !== undefined) body[k] = b[k]; });
        if (b.mblNo !== undefined) body.mblMawbNo = b.mblNo;
        if (b.hblNo !== undefined) body.hblHawbNo = b.hblNo;
        const before = toClient(row);
        const data = buildData(body, row);
        data.updated_by_id = me.id;
        await row.update(data);
        await row.reload();
        const after = toClient(row);

        const changed = AWB_FIELDS.filter((k) => `${before[k] ?? ""}` !== `${after[k] ?? ""}`);
        if (changed.length) {
            await logActivity(req, me, {
                module: "EXP_BOOKING", action: "UPDATE", recordId: row.id,
                description: `Airway bill ${after.hblNo || after.mblNo || ""} updated on booking '${noOf(row)}' (${changed.join(", ")})`,
            });
        }
        return res.json({ status: 1, message: "Airway bill saved", data: after });
    } catch (err) {
        console.error("updateAirwayBill:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


module.exports = {
    getBookings, getBooking, createBooking, updateBooking, bulkUpdateBookings,
    getHistory, uploadFile, getRatesFromQuotation,
    getAirwayBills, updateAirwayBill,
};
