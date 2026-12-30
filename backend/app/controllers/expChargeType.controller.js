"use strict";

// Export charge types — separate master from the Quotation charge types.

const Sequelize = require("sequelize");
const MODELS    = require("../models");
const appUtil   = require("../appUtil");
const { logActivity } = require("./activityLog.controller");

const Op                 = Sequelize.Op;
const ExpChargeTypeModel = MODELS.expChargeType;

const FIELDS = [
    "mode", "chargeName", "chargeDescription", "chargeCode", "accountingName",
    "ledgerGroup", "openingBalanceType", "ledgerOpeningBalance", "ledgerBalanceDate",
    "applicableTo", "defaultRate", "currency", "sequenceNo", "isActive",
    "gstApplicable", "gstPercent", "shipmentTypes", "incotermsChargeGroup", "serviceTaxCategory",
    "payableBy", "serviceAccountingCode", "tdsApplicable",
    "purchaseBillType", "expenseTowards", "sellingBillType", "buyrateCompanyType",
];
const BOOLEANS = ["gstApplicable", "tdsApplicable"];

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};

const parseArr = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) {
        try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; }
        catch { return raw.split(",").map((s) => s.trim()).filter(Boolean); }
    }
    return [];
};

const clean = (f, v) => {
    if (BOOLEANS.includes(f)) return v === true || v === 1 || v === "1" || v === "true";
    if (f === "shipmentTypes") return parseArr(v);
    if (f === "ledgerBalanceDate") return v && !isNaN(new Date(v).getTime()) ? v : null;
    if (typeof v === "string") v = v.trim();
    return v === "" || v === undefined ? null : v;
};

const toClient = (row) => {
    const j = row.toJSON ? row.toJSON() : row;
    return { ...j, shipmentTypes: parseArr(j.shipmentTypes), gstApplicable: !!j.gstApplicable, tdsApplicable: !!j.tdsApplicable };
};

const validate = (d, isCreate) => {
    if (isCreate || d.chargeName !== undefined) if (!d.chargeName) return "Charge Name is required";
    if (isCreate || d.mode !== undefined)       if (!d.mode)       return "Mode is required";
    if (isCreate || d.isActive !== undefined)   if (!d.isActive)   return "Is Active is required";
    if (isCreate || d.shipmentTypes !== undefined) if (!d.shipmentTypes?.length) return "Select at least one Shipment Type";
    if (isCreate || d.serviceAccountingCode !== undefined) if (!d.serviceAccountingCode) return "Service Accounting Code is required";
    if (d.gstApplicable && d.gstPercent !== null && d.gstPercent !== undefined && isNaN(parseFloat(d.gstPercent))) return "GST Percentage must be a number";
    return null;
};


// POST expChargeType/getChargeTypes  { search?, shipmentType?, activeOnly? }
const getChargeTypes = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { search, shipmentType, activeOnly } = req.body || {};
        const where = { status: 1 };
        if (`${search ?? ""}`.trim()) where.chargeName = { [Op.like]: `%${search.trim()}%` };
        if (activeOnly) where.isActive = "ACTIVE";

        let rows = (await ExpChargeTypeModel.findAll({ where, order: [["chargeName", "ASC"]] })).map(toClient);
        if (shipmentType) rows = rows.filter((r) => !r.shipmentTypes.length || r.shipmentTypes.includes(shipmentType));

        return res.json({ status: 1, message: "Charge types fetched", data: rows });
    } catch (err) {
        console.error("expChargeType.getChargeTypes:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expChargeType/create
const createChargeType = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const b = req.body || {};
        const data = { created_by_id: me.id, status: 1 };
        FIELDS.forEach((f) => { if (b[f] !== undefined) data[f] = clean(f, b[f]); });
        if (data.chargeName) data.chargeName = `${data.chargeName}`.toUpperCase();
        if (!data.gstApplicable) data.gstPercent = null;

        const bad = validate(data, true);
        if (bad) return res.status(400).json({ status: 0, message: bad });

        const exists = await ExpChargeTypeModel.findOne({ where: { status: 1, chargeName: data.chargeName } });
        if (exists) return res.status(409).json({ status: 0, message: `Charge type '${data.chargeName}' already exists` });

        const created = await ExpChargeTypeModel.create(data);
        logActivity(req, me, {
            module: "EXP_CHARGE_TYPE", action: "CREATE", recordId: created.id,
            description: `Created export charge type '${created.chargeName}'`,
        });

        return res.json({ status: 1, message: "Charge type created", data: toClient(created) });
    } catch (err) {
        console.error("expChargeType.create:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expChargeType/update  { id, ...fields }
const updateChargeType = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "id required" });

        const row = await ExpChargeTypeModel.findByPk(b.id);
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Charge type not found" });

        const data = { updated_by_id: me.id };
        FIELDS.forEach((f) => { if (b[f] !== undefined) data[f] = clean(f, b[f]); });
        if (data.chargeName) data.chargeName = `${data.chargeName}`.toUpperCase();
        if (data.gstApplicable === false) data.gstPercent = null;

        const bad = validate(data, false);
        if (bad) return res.status(400).json({ status: 0, message: bad });

        if (data.chargeName && data.chargeName !== row.chargeName) {
            const dup = await ExpChargeTypeModel.findOne({ where: { status: 1, chargeName: data.chargeName, id: { [Op.ne]: row.id } } });
            if (dup) return res.status(409).json({ status: 0, message: `Charge type '${data.chargeName}' already exists` });
        }

        await row.update(data);
        logActivity(req, me, {
            module: "EXP_CHARGE_TYPE", action: "UPDATE", recordId: row.id,
            description: `Updated export charge type '${row.chargeName}'`,
        });

        return res.json({ status: 1, message: "Charge type updated", data: toClient(row) });
    } catch (err) {
        console.error("expChargeType.update:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expChargeType/delete  { id }   (soft delete — lines already on bookings keep their name)
const deleteChargeType = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const row = req.body?.id ? await ExpChargeTypeModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Charge type not found" });
        await row.update({ status: 2, updated_by_id: me.id });
        logActivity(req, me, { module: "EXP_CHARGE_TYPE", action: "DELETE", recordId: row.id, description: `Deleted export charge type '${row.chargeName}'` });
        return res.json({ status: 1, message: "Charge type deleted" });
    } catch (err) {
        console.error("expChargeType.delete:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getChargeTypes, createChargeType, updateChargeType, deleteChargeType };
