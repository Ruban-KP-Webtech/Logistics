"use strict";
const Sequelize = require("sequelize");
const MODELS  = require("../models");
const appUtil = require("../appUtil");
const { logActivity } = require("./activityLog.controller");

const Op = Sequelize.Op;
const ChargeTypeModel = MODELS.chargeType;

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};

const FIELDS = [
    "mode", "chargeName", "chargeDescription", "chargeCode", "accountingName",
    "ledgerGroup", "openingBalanceType", "ledgerOpeningBalance", "ledgerBalanceDate",
    "applicableTo", "defaultRate", "currency", "sequenceNo", "isActive",
    "gstApplicable", "gstPercent",  "shipmentType", "incotermsChargeGroup", "serviceTaxCategory",
    "payableBy", "serviceAccountingCode", "brokerage",
];

const clean = (f, v) => {
    if (f === "gstApplicable") return Boolean(v);
    if (f === "ledgerBalanceDate") return (v && v !== "Invalid date" && !isNaN(new Date(v).getTime())) ? v : null;
    return v === "" ? null : v;
};

// POST chargeType/getChargeTypes
const getChargeTypes = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { search } = req.body || {};
        const where = { status: 1 };
        if (search?.trim()) where.chargeName = { [Op.like]: `%${search.trim()}%` };
        const data = await ChargeTypeModel.findAll({ where, order: [["chargeName", "ASC"]] });
        return res.json({ status: 1, message: "Charge types fetched", data });
    } catch (err) {
        console.error("getChargeTypes:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST chargeType/create
const createChargeType = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        if (!b.chargeName?.trim()) return res.status(400).json({ status: 0, message: "Charge Name is required" });

        const data = { created_by_id: me.id, status: 1 };
        FIELDS.forEach((f) => { if (b[f] !== undefined) data[f] = clean(f, b[f]); });

        const created = await ChargeTypeModel.create(data);
        logActivity(req, me, {
            module: "CHARGE_TYPE", action: "CREATE", recordId: created.id,
            description: `Created charge type '${created.chargeName}'`,
        });

        console.log("created charge type =", created);
        
        return res.json({ status: 1, message: "Charge type created", data: created });
    } catch (err) {
        console.error("createChargeType:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST chargeType/update  (also soft delete { id, status: 2 })
const updateChargeType = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        if (!b.id) return res.status(400).json({ status: 0, message: "id required" });

        const row = await ChargeTypeModel.findByPk(b.id);
        if (!row) return res.status(400).json({ status: 0, message: "Charge type not found" });

        const data = { updated_by_id: me.id };
        FIELDS.forEach((f) => { if (b[f] !== undefined) data[f] = clean(f, b[f]); });
        if (b.status !== undefined) data.status = Number(b.status);

        await row.update(data);
        logActivity(req, me, {
            module: "CHARGE_TYPE", action: Number(b.status) === 2 ? "DELETE" : "UPDATE", recordId: row.id,
            description: `${Number(b.status) === 2 ? "Deleted" : "Updated"} charge type '${row.chargeName}'`,
        });
        return res.json({ status: 1, message: "Charge type updated", data: row });
    } catch (err) {
        console.error("updateChargeType:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getChargeTypes, createChargeType, updateChargeType };