"use strict";

const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const Op               = Sequelize.Op;
const ActivityLogModel = MODELS.activityLog;
const EmployeeModel    = MODELS.employee;



// ─── Logger helper (import this from other controllers) ───────────────────────
// Fire-and-forget: never blocks or breaks the main request.
//
// Usage:
//   const { logActivity } = require("./activityLog.controller");
//   logActivity(req, me, { module: "LEAD", action: "CREATE", recordId: created.id,
//                          description: `Created lead '${created.companyName}'` });

const logActivity = (req, employee, { module, action, recordId = null, description = null, meta = null }) => {
    try {
        const ip = (req?.headers?.["x-forwarded-for"] || "").split(",")[0].trim()
                || req?.socket?.remoteAddress || null;

        // returns the promise: callers may `await` it (History tabs reload right after a save), or ignore it
        return ActivityLogModel.create({
            employeeId: employee?.id ?? null,
            module, action, recordId, description, meta, ip,
        }).catch((e) => console.error("logActivity:", module, action, recordId, e.message));
    } catch (e) {
        console.error("logActivity:", e.message);
        return Promise.resolve();
    }
};



// ─── API: fetch logs (Administrator) ──────────────────────────────────────────

// POST log/getLogs
// body: { limit, offset, module, action, employeeId, recordId, dateFrom, dateTo, search }
const getLogs = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const me = await appUtil.getEmployeeFromToken(auth);
        if (!me) return res.status(403).json({ status: 0, message: "Invalid token" });
        if (Number(me.is_admin) !== 1) {
            return res.status(403).json({ status: 0, message: "Only main admin allowed" });
        }

        const {
            limit = 25, offset = 0,
            module: mod, action, employeeId, recordId,
            dateFrom, dateTo, search,
        } = req.body || {};

        const where = {};
        if (mod)        where.module     = mod;
        if (action)     where.action     = action;
        if (employeeId) where.employeeId = Number(employeeId);
        if (recordId)   where.recordId   = Number(recordId);
        if (search?.trim()) where.description = { [Op.like]: `%${search.trim()}%` };

        if (dateFrom || dateTo) {
            where.createdAt = {};
            if (dateFrom) where.createdAt[Op.gte] = new Date(`${dateFrom}T00:00:00`);
            if (dateTo)   where.createdAt[Op.lte] = new Date(`${dateTo}T23:59:59`);
        }

        const { rows, count } = await ActivityLogModel.findAndCountAll({
            where,
            order:  [["id", "DESC"]],
            limit:  parseInt(limit)  || 25,
            offset: parseInt(offset) || 0,
            include: [{
                model:      EmployeeModel,
                as:         "employee",
                attributes: ["id", "firstname", "lastname", "email"],
            }],
        });

        const data = rows.map((r) => {
            const j = r.toJSON();
            j.employeeName = j.employee
                ? `${j.employee.firstname || ""} ${j.employee.lastname || ""}`.trim() || j.employee.email
                : "System";
            return j;
        });

        return res.json({ status: 1, message: "Logs fetched successfully", count, data });
    } catch (err) {
        console.error("getLogs:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// ─── Record history (History tabs of Booking / Billing / Bill of Lading) ───────

/** what each logged action is called in a History tab */
const ACTION_LABELS = {
    CREATE: "Created", UPDATE: "Updated", DELETE: "Deleted", VIEW: "Opened", PREVIEW: "Previewed", PRINT: "Printed",
    EXPORT_XLS: "Exported XLS", UPLOAD: "Uploaded", CONFIRM: "Confirmed", REVERT: "Reverted to Draft",
    REFRESH: "Refreshed from Booking", FINALIZE: "Finalised", CANCEL: "Cancelled", CREATE_BILL: "Bill Created",
    CREATE_BL: "BL Created", BL_CONFIRMED: "BL Confirmed", CHA_COMPLETED: "CHA Completed",
};
const actionLabel = (a) => ACTION_LABELS[a] || `${a || ""}`.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** activity-log rows → History tab rows: one row per changed field, or one row for the event */
const historyRows = (logs) => {
    const rows = [];
    (logs || []).forEach((l) => {
        const e = l.employee;
        const by = e ? (`${e.firstname || ""} ${e.lastname || ""}`.trim() || e.email || "") : "";
        let meta = l.meta;
        if (typeof meta === "string") { try { meta = JSON.parse(meta); } catch { meta = {}; } }
        const changes = Array.isArray(meta?.changes) ? meta.changes : [];
        const base = { action: actionLabel(l.action), actionKey: l.action, changedBy: by, changedDate: l.createdAt };
        if (changes.length) changes.forEach((c) => rows.push({ ...base, field: c.field, oldValue: c.oldValue ?? "", newValue: c.newValue ?? "" }));
        else rows.push({ ...base, field: "", oldValue: "", newValue: l.description || "" });
    });
    return rows;
};

/** loads a record's history (newest first) in History-tab shape */
const getRecordHistory = async (module, recordId) => {
    const logs = await ActivityLogModel.findAll({
        where: { module, recordId: Number(recordId) || 0 },
        include: [{ model: EmployeeModel, as: "employee", attributes: ["firstname", "lastname", "email"] }],
        order: [["createdAt", "DESC"], ["id", "DESC"]], limit: 500,
    });
    return historyRows(logs);
};

// POST log/view  { module, recordId, action, note? }
//   The screens call this when someone opens / previews / prints / exports a record, so the
//   History tab shows who looked at it. The same person doing the same thing on the same
//   record within 10 minutes is logged once.
const VIEW_MODULES = ["EXP_BOOKING", "IMP_BOOKING", "EXP_BILL", "EXP_BL"];
const VIEW_ACTIONS = { VIEW: "Opened", PREVIEW: "Previewed", PRINT: "Printed", EXPORT_XLS: "Exported XLS" };
const logView = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const me = await appUtil.getEmployeeFromToken(auth);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { module: mod, recordId, action = "VIEW", note } = req.body || {};
        if (!VIEW_MODULES.includes(mod) || !VIEW_ACTIONS[action] || !Number(recordId))
            return res.status(400).json({ status: 0, message: "module, recordId and action are required" });
        const recent = await ActivityLogModel.findOne({
            where: { employeeId: me.id, module: mod, recordId: Number(recordId), action,
                     createdAt: { [Op.gte]: new Date(Date.now() - 10 * 60 * 1000) } },
        });
        if (recent) return res.json({ status: 1, message: "Already logged", logged: false });
        const text = `${VIEW_ACTIONS[action]}${note ? ` — ${`${note}`.slice(0, 120)}` : ""}`;
        logActivity(req, me, { module: mod, action, recordId: Number(recordId), description: text });
        return res.json({ status: 1, message: "Logged", logged: true });
    } catch (err) {
        console.error("logView:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { logActivity, getLogs, logView, getRecordHistory, historyRows, actionLabel };

