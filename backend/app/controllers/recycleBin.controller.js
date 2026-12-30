"use strict";

const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const { logActivity } = require("./activityLog.controller");

const Op = Sequelize.Op;


// ─── Module registry ──────────────────────────────────────────────────────────
// Maps the module key (sent from the UI) to its model + a label builder.

const REGISTRY = {
    LEAD: {
        model:     MODELS.lead,
        title:     (r) => r.companyName,
        subtitle:  (r) => `${r.city || ""} ${r.country || ""}`.trim(),
    },
    ENQUIRY: {
        model:     MODELS.enquiry,
        title:     (r) => `${r.enquiryNo || "Enquiry"} — ${r.company}`,
        subtitle:  (r) => r.contactName || "",
    },
    QUOTATION: {
        model:     MODELS.quotation,
        title:     (r) => `${r.quotationNo || "Quotation"} — ${r.company}`,
        subtitle:  (r) => r.contactName || "",
    },
    COMPANY: {
        model:     MODELS.company,
        title:     (r) => r.companyName,
        subtitle:  (r) => (Array.isArray(r.companyTypes) ? r.companyTypes : (() => { try { return JSON.parse(r.companyTypes || "[]"); } catch { return []; } })()).join(", "),
    },
    EXP_BOOKING: {
        model:     MODELS.expBooking,
        title:     (r) => `${r.bookingNo || "Export Booking"} — ${r.shipper}`,
        subtitle:  (r) => `${r.consignee || ""}${r.shipmentType ? " · " + r.shipmentType : ""}`,
    },
    IMP_BOOKING: {
        model:     MODELS.impBooking,
        title:     (r) => `${r.bookingNo || "Import Booking"} — ${r.consignee}`,
        subtitle:  (r) => `${r.shipper || ""}${r.shipmentType ? " · " + r.shipmentType : ""}`,
    },
};


// ─── Helpers ──────────────────────────────────────────────────────────────────

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};

const isMainAdmin = (emp) => emp && Number(emp.is_admin) === 1;


// ─── API ──────────────────────────────────────────────────────────────────────

// POST recycle/getBin  { module?, limit, offset, search }
// module omitted → returns deleted items from ALL modules merged.
const getBin = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!isMainAdmin(me)) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        const { module: mod, limit = 25, offset = 0, search = "" } = req.body || {};
        const keys = mod ? [mod] : Object.keys(REGISTRY);

        let all = [];
        for (const key of keys) {
            const entry = REGISTRY[key];
            if (!entry) continue;

            const rows = await entry.model.findAll({
                where: { status: 2 },
                order: [["updatedAt", "DESC"]],
            });

            rows.forEach((r) => {
                const j = r.toJSON();
                all.push({
                    module:    key,
                    id:        j.id,
                    title:     entry.title(j),
                    subtitle:  entry.subtitle(j),
                    deletedAt: j.updatedAt,
                });
            });
        }

        // client-style search over title/subtitle
        if (search?.trim()) {
            const q = search.trim().toLowerCase();
            all = all.filter((x) =>
                (x.title || "").toLowerCase().includes(q) ||
                (x.subtitle || "").toLowerCase().includes(q)
            );
        }

        // newest deleted first, then paginate the merged list
        all.sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
        const count = all.length;
        const paged = all.slice(parseInt(offset) || 0, (parseInt(offset) || 0) + (parseInt(limit) || 25));

        return res.json({ status: 1, message: "Recycle bin fetched successfully", count, data: paged });
    } catch (err) {
        console.error("getBin:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST recycle/restore  { module, id }   → status back to 1
const restore = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!isMainAdmin(me)) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        const { module: mod, id } = req.body || {};
        const entry = REGISTRY[mod];
        if (!entry) return res.status(400).json({ status: 0, message: "Invalid module" });
        if (!id) return res.status(400).json({ status: 0, message: "id required" });

        const row = await entry.model.findByPk(id);
        if (!row) return res.status(400).json({ status: 0, message: "Record not found" });
        if (Number(row.status) !== 2) return res.status(400).json({ status: 0, message: "Record is not in recycle bin" });

        await row.update({ status: 1, updated_by_id: me.id });

        logActivity(req, me, {
            module: mod, action: "RESTORE", recordId: row.id,
            description: `Restored ${mod.toLowerCase()} #${row.id} from recycle bin`,
        });

        return res.json({ status: 1, message: "Restored successfully" });
    } catch (err) {
        console.error("restore:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST recycle/purge  { module, id }   → permanent delete
const purge = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!isMainAdmin(me)) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        const { module: mod, id } = req.body || {};
        const entry = REGISTRY[mod];
        if (!entry) return res.status(400).json({ status: 0, message: "Invalid module" });
        if (!id) return res.status(400).json({ status: 0, message: "id required" });

        const row = await entry.model.findByPk(id);
        if (!row) return res.status(400).json({ status: 0, message: "Record not found" });
        if (Number(row.status) !== 2) return res.status(400).json({ status: 0, message: "Only recycle-bin items can be purged" });

        await row.destroy();

        logActivity(req, me, {
            module: mod, action: "PURGE", recordId: id,
            description: `Permanently deleted ${mod.toLowerCase()} #${id}`,
        });

        return res.json({ status: 1, message: "Permanently deleted" });
    } catch (err) {
        console.error("purge:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST recycle/emptyBin  { module? }   → purge everything (optionally one module)
const emptyBin = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!isMainAdmin(me)) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        const { module: mod } = req.body || {};
        const keys = mod ? [mod] : Object.keys(REGISTRY);

        let total = 0;
        for (const key of keys) {
            const entry = REGISTRY[key];
            if (!entry) continue;
            total += await entry.model.destroy({ where: { status: 2 } });
        }

        logActivity(req, me, {
            module: mod || "ALL", action: "PURGE",
            description: `Emptied recycle bin (${total} record(s))`,
            meta: { module: mod || "ALL", count: total },
        });

        return res.json({ status: 1, message: `${total} record(s) permanently deleted` });
    } catch (err) {
        console.error("emptyBin:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


module.exports = { getBin, restore, purge, emptyBin };

