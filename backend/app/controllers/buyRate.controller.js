"use strict";

const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const { logActivity } = require("./activityLog.controller");

const Op           = Sequelize.Op;
const BuyRateModel = MODELS.buyRate;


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

const parseCharges = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
        try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; }
        catch { return []; }
    }
    return [];
};

const FIELDS = [
    "companyType", "companyName", "portOfLoading", "portOfDestination",
    "shipmentType", "cargoType", "containerType", "validFrom", "validTo",
    "currency", "totalAmount", "remarks",
];


// ─── Buy Rates ────────────────────────────────────────────────────────────────

// POST buyrate/getBuyRates
const getBuyRates = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "buyRateMaster")) return res.status(403).json({ status: 0, message: "Access denied" });

        const {
            limit = 10, offset = 0,
            companyType, companyName, portOfLoading, portOfDestination,
            dateFrom, dateTo, status,
        } = req.body || {};

        const where = {};
        if (status !== null && status !== undefined && status !== "null") where.status = Number(status);
        else where.status = { [Op.in]: [0, 1] };

        if (companyType)               where.companyType       = companyType;
        if (companyName?.trim())       where.companyName       = { [Op.like]: `%${companyName.trim()}%` };
        if (portOfLoading?.trim())     where.portOfLoading     = { [Op.like]: `%${portOfLoading.trim()}%` };
        if (portOfDestination?.trim()) where.portOfDestination = { [Op.like]: `%${portOfDestination.trim()}%` };

        // filter by validity window overlap with the searched range
        if (dateFrom) where.validTo   = { [Op.gte]: dateFrom };
        if (dateTo)   where.validFrom = { [Op.lte]: dateTo };

        const { rows, count } = await BuyRateModel.findAndCountAll({
            where, order: [["id", "DESC"]],
            limit: parseInt(limit) || 10, offset: parseInt(offset) || 0,
        });

        logActivity(req, me, {
            module: "BUY_RATE",
            action: (companyType || companyName || portOfLoading || portOfDestination || dateFrom || dateTo) ? "SEARCH" : "VIEW",
            description: "Viewed buy rate master listing",
        });

        return res.json({ status: 1, message: "Buy rates fetched successfully", count, data: rows });
    } catch (err) {
        console.error("getBuyRates:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST buyrate/create
const createBuyRate = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "buyRateMaster")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.companyName?.trim()) return res.status(400).json({ status: 0, message: "Company Name is required" });

        const data = { created_by_id: me.id, status: b.status !== undefined ? Number(b.status) : 1 };
        FIELDS.forEach((f) => { if (b[f] !== undefined) data[f] = b[f] || null; });
        data.charges = parseCharges(b.charges);

        const created = await BuyRateModel.create(data);

        logActivity(req, me, {
            module: "BUY_RATE", action: "CREATE", recordId: created.id,
            description: `Created buy rate for '${created.companyName}' (${created.portOfLoading || "?"} → ${created.portOfDestination || "?"})`,
        });

        return res.json({ status: 1, message: "Buy rate created successfully", data: created });
    } catch (err) {
        console.error("createBuyRate:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST buyrate/update  (also soft delete { id, status: 2 })
const updateBuyRate = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "buyRateMaster")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "Buy rate id required" });

        const row = await BuyRateModel.findByPk(b.id);
        if (!row) return res.status(400).json({ status: 0, message: "Buy rate not found" });

        const data = { updated_by_id: me.id };
        FIELDS.forEach((f) => { if (b[f] !== undefined) data[f] = b[f]; });
        if (b.charges !== undefined) data.charges = parseCharges(b.charges);
        if (b.status  !== undefined) data.status  = Number(b.status);

        await row.update(data);

        const isDelete = Number(b.status) === 2;
        logActivity(req, me, {
            module: "BUY_RATE",
            action: isDelete ? "DELETE" : "UPDATE",
            recordId: row.id,
            description: isDelete
                ? `Deleted buy rate for '${row.companyName}'`
                : `Updated buy rate for '${row.companyName}'`,
        });

        return res.json({ status: 1, message: "Buy rate updated successfully", data: row });
    } catch (err) {
        console.error("updateBuyRate:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST buyrate/bulkUpdate  { ids: [], status: 2 }
const bulkUpdateBuyRates = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!hasPermission(me, "buyRateMaster")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { ids, status } = req.body || {};
        if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ status: 0, message: "ids array required" });
        if (status === undefined) return res.status(400).json({ status: 0, message: "status required" });

        const [affected] = await BuyRateModel.update(
            { status: Number(status), updated_by_id: me.id },
            { where: { id: { [Op.in]: ids } } }
        );

        logActivity(req, me, {
            module: "BUY_RATE",
            action: Number(status) === 2 ? "DELETE" : "UPDATE",
            description: `Bulk ${Number(status) === 2 ? "deleted" : "updated"} ${affected} buy rate(s)`,
            meta: { ids, status: Number(status) },
        });

        return res.json({ status: 1, message: `${affected} buy rate(s) updated`, affected });
    } catch (err) {
        console.error("bulkUpdateBuyRates:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


module.exports = { getBuyRates, createBuyRate, updateBuyRate, bulkUpdateBuyRates };




