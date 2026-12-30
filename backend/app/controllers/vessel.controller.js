"use strict";

const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const { logActivity } = require("./activityLog.controller");

const Op          = Sequelize.Op;
const VesselModel = MODELS.vessel;


// ─── Helpers ──────────────────────────────────────────────────────────────────

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};

const clean = (v) => (typeof v === "string" ? v.trim() : v) || null;


// ─── Vessels ──────────────────────────────────────────────────────────────────

// POST vessel/getVessels  { search?, liner? }
const getVessels = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { search, liner } = req.body || {};
        const where = { status: 1 };

        if (liner?.trim()) where.liner = liner.trim();
        if (search?.trim()) {
            const s = `%${search.trim()}%`;
            where[Op.or] = [
                { vesselName: { [Op.like]: s } },
                { vesselCode: { [Op.like]: s } },
                { vesselImo:  { [Op.like]: s } },
            ];
        }

        const rows = await VesselModel.findAll({
            where,
            attributes: ["id", "vesselCode", "vesselName", "vesselImo", "liner", "description"],
            order:      [["vesselName", "ASC"]],
        });

        return res.json({ status: 1, message: "Vessels fetched successfully", data: rows });
    } catch (err) {
        console.error("getVessels:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST vessel/create  { vesselCode, vesselName, vesselImo, liner, description }
const createVessel = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const b = req.body || {};
        const vesselName = clean(b.vesselName);
        const vesselCode = clean(b.vesselCode);
        const vesselImo  = clean(b.vesselImo);

        if (!vesselName) return res.status(400).json({ status: 0, message: "Vessel name is required" });
        if (vesselImo && !/^\d{7}$/.test(vesselImo)) {
            return res.status(400).json({ status: 0, message: "Vessel IMO must be 7 digits" });
        }

        // duplicate check: same name, or same code / IMO when given
        const dupOr = [{ vesselName: { [Op.like]: vesselName } }];
        if (vesselCode) dupOr.push({ vesselCode: { [Op.like]: vesselCode } });
        if (vesselImo)  dupOr.push({ vesselImo });

        const exists = await VesselModel.findOne({ where: { status: { [Op.ne]: 2 }, [Op.or]: dupOr } });
        if (exists) {
            return res.status(409).json({ status: 0, message: `Vessel already exists (${exists.vesselName})` });
        }

        const created = await VesselModel.create({
            vesselCode, vesselName, vesselImo,
            liner:         clean(b.liner),
            description:   clean(b.description),
            created_by_id: me.id,
        });

        logActivity(req, me, {
            module: "VESSEL", action: "CREATE", recordId: created.id,
            description: `Added vessel '${created.vesselName}'`,
        });

        return res.json({ status: 1, message: "Vessel added successfully", data: created });
    } catch (err) {
        console.error("createVessel:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// POST vessel/update  { id, vesselCode, vesselName, vesselImo, liner, description }
const updateVessel = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        const row = b.id ? await VesselModel.findByPk(b.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Vessel not found" });

        const vesselName = b.vesselName !== undefined ? clean(b.vesselName) : row.vesselName;
        const vesselCode = b.vesselCode !== undefined ? clean(b.vesselCode) : row.vesselCode;
        const vesselImo  = b.vesselImo  !== undefined ? clean(b.vesselImo)  : row.vesselImo;
        if (!vesselName) return res.status(400).json({ status: 0, message: "Vessel name is required" });
        if (vesselImo && !/^\d{7}$/.test(vesselImo)) return res.status(400).json({ status: 0, message: "Vessel IMO must be 7 digits" });

        const dupOr = [{ vesselName: { [Op.like]: vesselName } }];
        if (vesselCode) dupOr.push({ vesselCode: { [Op.like]: vesselCode } });
        if (vesselImo)  dupOr.push({ vesselImo });
        const exists = await VesselModel.findOne({ where: { status: { [Op.ne]: 2 }, id: { [Op.ne]: row.id }, [Op.or]: dupOr } });
        if (exists) return res.status(409).json({ status: 0, message: `Another vessel has the same name, code or IMO (${exists.vesselName})` });

        await row.update({
            vesselName, vesselCode, vesselImo,
            liner:       b.liner !== undefined ? clean(b.liner) : row.liner,
            description: b.description !== undefined ? clean(b.description) : row.description,
            updated_by_id: me.id,
        });
        logActivity(req, me, { module: "VESSEL", action: "UPDATE", recordId: row.id, description: `Updated vessel '${row.vesselName}'` });
        return res.json({ status: 1, message: "Vessel updated successfully", data: row });
    } catch (err) {
        console.error("updateVessel:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST vessel/delete  { id }   (soft delete)
const deleteVessel = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const row = req.body?.id ? await VesselModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Vessel not found" });
        await row.update({ status: 2, updated_by_id: me.id });
        logActivity(req, me, { module: "VESSEL", action: "DELETE", recordId: row.id, description: `Deleted vessel '${row.vesselName}'` });
        return res.json({ status: 1, message: "Vessel deleted" });
    } catch (err) {
        console.error("deleteVessel:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = {
    getVessels,
    createVessel,
    updateVessel,
    deleteVessel,
};
