// "use strict";

// const { logActivity } = require("./activityLog.controller");

// const Sequelize = require("sequelize");
// const env       = require("dotenv");

// env.config();

// const MODELS  = require("../models");
// const appUtil = require("../appUtil");

// const Op            = Sequelize.Op;
// const MasterModel   = MODELS.master;
// const EmployeeModel = MODELS.employee;

// const VALID_TYPES = ["LEAD_SOURCE", "CARGO_TYPE", "SERVICE_TYPE", "TEMPLATE", "FOLLOW_TYPE", "SALES_CONTACT",  "SHIPMENT_TYPE", "PACKAGE_TYPE", "SHIPMENT_TERM"];



// // ─── Helpers ──────────────────────────────────────────────────────────────────

// const getEmployee = async (req) => {
//     const auth = req.headers.authorization;
//     if (!auth) return null;
//     return await appUtil.getEmployeeFromToken(auth) || null;
// };



// // ─── Masters ──────────────────────────────────────────────────────────────────

// // POST master/getMasters
// // Returns all active options grouped by type, plus active employees for Sales Contact.
// const getMasters = async (req, res) => {
//     try {
//         const me = await getEmployee(req);
//         if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

//         const rows = await MasterModel.findAll({
//             where: { status: 1 },
//             order: [["name", "ASC"]],
//         });

//         const grouped = {};
//         VALID_TYPES.forEach((t) => { grouped[t] = []; });
//         rows.forEach((r) => {
//             if (!grouped[r.type]) grouped[r.type] = [];
//             grouped[r.type].push(r.name);
//         });

//         const employees = await EmployeeModel.findAll({
//             where:      { status: 1 },
//             attributes: ["id", "firstname", "lastname", "email"],
//             order:      [["firstname", "ASC"]],
//         });

//         const salesContacts = employees.map((e) =>
//             `${e.firstname || ""} ${e.lastname || ""}`.trim() || e.email
//         );

//         return res.json({
//             status:  1,
//             message: "Masters fetched successfully",
//             data: {
//                 leadSources:   grouped.LEAD_SOURCE,
//                 cargoTypes:    grouped.CARGO_TYPE,
//                 serviceTypes:  grouped.SERVICE_TYPE,
//                 templates:     grouped.TEMPLATE,
//                 followTypes:   grouped.FOLLOW_TYPE,
//                 shipmentTypes: grouped.SHIPMENT_TYPE,
//                 packageTypes:  grouped.PACKAGE_TYPE,
//                 shipmentTerms: grouped.SHIPMENT_TERM,
//                 salesContacts,
//             },
//         });
//     } catch (err) {
//         console.error("getMasters:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };

// // POST master/addMaster  { type, name }
// const addMaster = async (req, res) => {
//     try {
//         const me = await getEmployee(req);
//         if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

//         const type = (req.body?.type || "").trim().toUpperCase();
//         const name = (req.body?.name || "").trim();

//         if (!VALID_TYPES.includes(type)) {
//             return res.status(400).json({ status: 0, message: `Invalid type. Allowed: ${VALID_TYPES.join(", ")}` });
//         }
//         if (!name) return res.status(400).json({ status: 0, message: "Name is required" });

//         const exists = await MasterModel.findOne({
//             where: { type, name: { [Op.like]: name } },
//         });
//         if (exists) {
//             if (Number(exists.status) !== 1) {
//                 await exists.update({ status: 1 });   // re-activate soft-deleted option
//                 return res.json({ status: 1, message: "Option restored", data: exists });
//             }
//             return res.status(409).json({ status: 0, message: "Option already exists" });
//         }

//         const created = await MasterModel.create({ type, name });

//           logActivity(req, me, { module: "MASTER", action: "CREATE", recordId: created.id,
//                          description: `Added ${type} option '${name}'` });


//         return res.json({ status: 1, message: "Option added successfully", data: created });
//     } catch (err) {
//         console.error("addMaster:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };

// // POST master/deleteMaster  { id }  (soft delete)
// const deleteMaster = async (req, res) => {
//     try {
//         const me = await getEmployee(req);
//         if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
//         if (Number(me.is_admin) !== 1) {
//             return res.status(403).json({ status: 0, message: "Only main admin allowed" });
//         }

//         const { id } = req.body || {};
//         if (!id) return res.status(400).json({ status: 0, message: "id required" });

//         const row = await MasterModel.findByPk(id);
//         if (!row) return res.status(400).json({ status: 0, message: "Option not found" });

//         await row.update({ status: 2 });
//         return res.json({ status: 1, message: "Option deleted successfully" });
//     } catch (err) {
//         console.error("deleteMaster:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };





// module.exports = { getMasters, addMaster, deleteMaster };



"use strict";

const { logActivity } = require("./activityLog.controller");

const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS  = require("../models");
const appUtil = require("../appUtil");

const Op            = Sequelize.Op;
const MasterModel   = MODELS.master;
const EmployeeModel = MODELS.employee;

const VALID_TYPES = ["LEAD_SOURCE", "CARGO_TYPE", "SERVICE_TYPE", "TEMPLATE", "FOLLOW_TYPE", "SALES_CONTACT", "SHIPMENT_TYPE", "PACKAGE_TYPE", "SHIPMENT_TERM", "PACKAGE_DETAILS", "SAC_CODE"];



// ─── Helpers ──────────────────────────────────────────────────────────────────

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};



// ─── Masters ──────────────────────────────────────────────────────────────────

// POST master/getMasters
// Returns all active options grouped by type, plus active employees for Sales Contact.
const getMasters = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const rows = await MasterModel.findAll({
            where: { status: 1 },
            order: [["name", "ASC"]],
        });

        const grouped = {};
        VALID_TYPES.forEach((t) => { grouped[t] = []; });
        rows.forEach((r) => {
            if (!grouped[r.type]) grouped[r.type] = [];
            grouped[r.type].push(r.name);
        });

        const employees = await EmployeeModel.findAll({
            where:      { status: 1 },
            attributes: ["id", "firstname", "lastname", "email"],
            order:      [["firstname", "ASC"]],
        });

        const salesContacts = employees.map((e) =>
            `${e.firstname || ""} ${e.lastname || ""}`.trim() || e.email
        );

        return res.json({
            status:  1,
            message: "Masters fetched successfully",
            data: {
                leadSources:   grouped.LEAD_SOURCE,
                cargoTypes:    grouped.CARGO_TYPE,
                serviceTypes:  grouped.SERVICE_TYPE,
                templates:     grouped.TEMPLATE,
                followTypes:   grouped.FOLLOW_TYPE,
                shipmentTypes: grouped.SHIPMENT_TYPE,
                packageTypes:  grouped.PACKAGE_TYPE,
                shipmentTerms: grouped.SHIPMENT_TERM,
                packageDetails: grouped.PACKAGE_DETAILS,
                sacCodes:      grouped.SAC_CODE,      // Service Accounting Codes for the charge type forms
                salesContacts,
                
            },
        });
    } catch (err) {
        console.error("getMasters:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST master/addMaster  { type, name }
const addMaster = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const type = (req.body?.type || "").trim().toUpperCase();
        const name = (req.body?.name || "").trim();

        if (!VALID_TYPES.includes(type)) {
            return res.status(400).json({ status: 0, message: `Invalid type. Allowed: ${VALID_TYPES.join(", ")}` });
        }
        if (!name) return res.status(400).json({ status: 0, message: "Name is required" });

        const exists = await MasterModel.findOne({
            where: { type, name: { [Op.like]: name } },
        });
        if (exists) {
            if (Number(exists.status) !== 1) {
                await exists.update({ status: 1 });   // re-activate soft-deleted option
                logActivity(req, me, {
                    module: "MASTER", action: "UPDATE", recordId: exists.id,
                    description: `Restored ${type} option '${name}'`,
                });
                return res.json({ status: 1, message: "Option restored", data: exists });
            }
            return res.status(409).json({ status: 0, message: "Option already exists" });
        }

        const created = await MasterModel.create({ type, name });

        logActivity(req, me, {
            module: "MASTER", action: "CREATE", recordId: created.id,
            description: `Added ${type} option '${name}'`,
        });

        return res.json({ status: 1, message: "Option added successfully", data: created });
    } catch (err) {
        console.error("addMaster:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST master/deleteMaster  { id }  (soft delete)
const deleteMaster = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (Number(me.is_admin) !== 1) {
            return res.status(403).json({ status: 0, message: "Only main admin allowed" });
        }

        const { id } = req.body || {};
        if (!id) return res.status(400).json({ status: 0, message: "id required" });

        const row = await MasterModel.findByPk(id);
        if (!row) return res.status(400).json({ status: 0, message: "Option not found" });

        await row.update({ status: 2 });

        logActivity(req, me, {
            module: "MASTER", action: "DELETE", recordId: row.id,
            description: `Deleted ${row.type} option '${row.name}'`,
        });

        return res.json({ status: 1, message: "Option deleted successfully" });
    } catch (err) {
        console.error("deleteMaster:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// POST master/listOptions  { type?, search?, includeInactive? }
//   Rows (id, type, name, status) for the Masters → Dropdown Options screen.
const listOptions = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { type, search, includeInactive } = req.body || {};
        const where = { status: includeInactive ? { [Op.in]: [0, 1] } : 1 };
        if (type) where.type = `${type}`.toUpperCase();
        if (`${search ?? ""}`.trim()) where.name = { [Op.like]: `%${search.trim()}%` };
        const rows = await MasterModel.findAll({ where, order: [["type", "ASC"], ["name", "ASC"]] });
        return res.json({ status: 1, message: "Options fetched", data: rows, types: VALID_TYPES });
    } catch (err) {
        console.error("listOptions:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST master/updateMaster  { id, name?, status? (1 active / 0 inactive) }
const updateMaster = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const b = req.body || {};
        const row = b.id ? await MasterModel.findByPk(b.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Option not found" });
        const data = {};
        if (b.name !== undefined) {
            const name = `${b.name || ""}`.trim();
            if (!name) return res.status(400).json({ status: 0, message: "Name is required" });
            const dup = await MasterModel.findOne({ where: { type: row.type, name: { [Op.like]: name }, id: { [Op.ne]: row.id }, status: { [Op.ne]: 2 } } });
            if (dup) return res.status(409).json({ status: 0, message: "Option already exists" });
            data.name = name;
        }
        if (b.status !== undefined && [0, 1].includes(Number(b.status))) data.status = Number(b.status);
        const old = row.name;
        await row.update(data);
        logActivity(req, me, { module: "MASTER", action: "UPDATE", recordId: row.id,
            description: `Updated ${row.type} option '${old}'${data.name && data.name !== old ? ` → '${data.name}'` : ""}${data.status !== undefined ? (data.status ? " (active)" : " (inactive)") : ""}` });
        return res.json({ status: 1, message: "Option updated", data: row });
    } catch (err) {
        console.error("updateMaster:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getMasters, addMaster, deleteMaster, listOptions, updateMaster };
