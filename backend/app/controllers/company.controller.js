"use strict";

// Company master — companies used as Shipper, Consignee, Forwarder, CHA, Transporter,
// Liner, Coloader, Notify Party, Overseas Agent and CFS in bookings.
// Each company has branches; a branch is one city with its own GSTIN.

const Sequelize = require("sequelize");
const MODELS    = require("../models");
const appUtil   = require("../appUtil");
const { logActivity } = require("./activityLog.controller");

const Op           = Sequelize.Op;
const CompanyModel = MODELS.company;
const BranchModel  = MODELS.companyBranch;

const COMPANY_TYPES = [
    "SHIPPER", "CONSIGNEE", "FORWARDER", "CHA", "TRANSPORTER",
    "LINER", "COLOADER", "NOTIFY_PARTY", "OVERSEAS_AGENT", "CFS",
];
const BRANCH_FIELDS = ["city", "state", "country", "pincode", "address", "gstin", "vatNo", "contactPerson", "phone", "email", "isDefault"];
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


// ─── Helpers ──────────────────────────────────────────────────────────────────

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};

const canEdit = (employee) => {
    if (!employee) return false;
    if (Number(employee.is_admin) === 1) return true;
    let p = employee.permissions || employee.permission || {};
    if (typeof p === "string") { try { p = JSON.parse(p); } catch { p = {}; } }
    // anyone who can open the company master or make export bookings may add companies
    return p?.companies === true || p?.companies?.view === true || p?.["exp-booking"] === true;
};

const parseArr = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } }
    return [];
};

const txt   = (v) => (typeof v === "string" ? v.trim() : v) || null;
const upper = (v) => { const t = txt(v); return t ? `${t}`.toUpperCase() : null; };

const branchToClient = (b) => {
    const j = b.toJSON ? b.toJSON() : b;
    return {
        id: j.id, city: j.city, state: j.state, country: j.country, pincode: j.pincode, address: j.address,
        gstin: j.gstin, vatNo: j.vatNo, contactPerson: j.contactPerson, phone: j.phone, email: j.email, isDefault: !!j.isDefault,
    };
};

const toClient = (c, branches) => {
    const j = c.toJSON ? c.toJSON() : c;
    return {
        id: j.id, companyName: j.companyName, companyCode: j.companyCode,
        companyTypes: parseArr(j.companyTypes), companyCategory: j.companyCategory || "DOMESTIC", panNo: j.panNo, website: j.website, remarks: j.remarks,
        isActive: !!j.isActive, createdAt: j.createdAt, updatedAt: j.updatedAt,
        branches: (branches || []).map(branchToClient),
    };
};

/** clean + validate the request body → { company, branches } or { error } */
const readBody = (b) => {
    const company = {
        companyName: upper(b.companyName),
        companyCode: upper(b.companyCode),
        companyTypes: [...new Set(parseArr(b.companyTypes).map((t) => `${t}`.toUpperCase()))],
        // DOMESTIC → GSTIN (and PAN); OVERSEAS → VAT No, no GSTIN / PAN
        companyCategory: upper(b.companyCategory) === "OVERSEAS" ? "OVERSEAS" : "DOMESTIC",
        panNo: upper(b.panNo),
        website: txt(b.website),
        remarks: txt(b.remarks),
        isActive: b.isActive === undefined ? true : (b.isActive === true || b.isActive === 1 || b.isActive === "1" || b.isActive === "true"),
    };
    if (!company.companyName) return { error: "Company Name is required" };
    if (!company.companyTypes.length) return { error: "Select at least one Company Type" };
    const badType = company.companyTypes.find((t) => !COMPANY_TYPES.includes(t));
    if (badType) return { error: `Unknown company type '${badType}'` };
    const overseas = company.companyCategory === "OVERSEAS";
    if (overseas) company.panNo = null;
    if (company.panNo && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(company.panNo)) return { error: "PAN must look like ABCDE1234F" };

    const list = parseArr(b.branches);
    if (!list.length) return { error: "Add at least one branch (city)" };

    const branches = [];
    const cities = new Set(), gstins = new Set();
    for (let i = 0; i < list.length; i++) {
        const r = list[i] || {};
        const br = { id: r.id ? Number(r.id) : null };
        BRANCH_FIELDS.forEach((f) => { br[f] = f === "isDefault" ? !!r[f] : txt(r[f]); });
        br.city    = upper(br.city);
        br.state   = upper(br.state);
        br.country = upper(br.country) || (overseas ? null : "INDIA");
        br.gstin   = overseas ? null : upper(br.gstin);
        br.vatNo   = overseas ? (upper(br.vatNo) || "").replace(/\s+/g, "") || null : null;
        const n = `Branch ${i + 1}`;
        if (!br.city) return { error: `${n}: City is required` };
        if (cities.has(br.city)) return { error: `City '${br.city}' is added twice — a company can have only one branch per city` };
        cities.add(br.city);
        if (br.gstin) {
            if (!GSTIN_RE.test(br.gstin)) return { error: `${n} (${br.city}): GSTIN '${br.gstin}' is not valid (15 characters, e.g. 33ABCDE1234F1Z5)` };
            if (gstins.has(br.gstin)) return { error: `GSTIN '${br.gstin}' is used on two branches` };
            gstins.add(br.gstin);
        }
        if (br.email && !EMAIL_RE.test(br.email)) return { error: `${n} (${br.city}): email is not valid` };
        branches.push(br);
    }
    if (!branches.some((x) => x.isDefault)) branches[0].isDefault = true;
    let seen = false;
    branches.forEach((x) => { if (x.isDefault) { if (seen) x.isDefault = false; seen = true; } });

    return { company, branches };
};

/** company name and GSTINs must be unique among active companies */
const checkDuplicates = async (company, branches, selfId = null) => {
    const others = { status: { [Op.ne]: 2 } };
    if (selfId) others.id = { [Op.ne]: selfId };

    const sameName = await CompanyModel.findOne({ where: { ...others, companyName: company.companyName } });
    if (sameName) return `Company '${company.companyName}' already exists — add a branch to it instead`;

    const gstins = branches.map((b) => b.gstin).filter(Boolean);
    if (gstins.length) {
        const where = { status: 1, gstin: { [Op.in]: gstins } };
        if (selfId) where.companyId = { [Op.ne]: selfId };
        const clash = await BranchModel.findOne({ where });
        if (clash) {
            const owner = await CompanyModel.findByPk(clash.companyId);
            if (owner && Number(owner.status) !== 2) return `GSTIN '${clash.gstin}' already belongs to ${owner.companyName} (${clash.city})`;
        }
    }
    return null;
};

const activeBranches = (companyIds) => BranchModel.findAll({
    where: { companyId: { [Op.in]: companyIds }, status: 1 },
    order: [["isDefault", "DESC"], ["city", "ASC"]],
});


// ─── API ──────────────────────────────────────────────────────────────────────

// POST company/getCompanies  { search?, type?, includeInactive?, limit?, offset? }
// `type` (e.g. "SHIPPER") limits to companies of that type — used by the booking pickers.
const getCompanies = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const { search, type, includeInactive, limit, offset = 0 } = req.body || {};
        const where = { status: 1 };
        if (!includeInactive) where.isActive = true;

        const rows = await CompanyModel.findAll({ where, order: [["companyName", "ASC"]] });
        const branches = rows.length ? await activeBranches(rows.map((r) => r.id)) : [];
        const byCompany = {};
        branches.forEach((b) => { (byCompany[b.companyId] = byCompany[b.companyId] || []).push(b); });

        let list = rows.map((r) => toClient(r, byCompany[r.id]));
        if (type) list = list.filter((c) => c.companyTypes.includes(`${type}`.toUpperCase()));
        if (`${search ?? ""}`.trim()) {
            const q = search.trim().toUpperCase();
            list = list.filter((c) =>
                `${c.companyName} ${c.companyCode || ""}`.toUpperCase().includes(q) ||
                c.branches.some((b) => `${b.city} ${b.gstin || ""} ${b.vatNo || ""}`.toUpperCase().includes(q)));
        }

        const count = list.length;
        if (limit) list = list.slice(Number(offset) || 0, (Number(offset) || 0) + Number(limit));
        return res.json({ status: 1, message: "Companies fetched", count, data: list, types: COMPANY_TYPES });
    } catch (err) {
        console.error("getCompanies:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST company/getCompany  { id }
const getCompany = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { id } = req.body || {};
        const row = id ? await CompanyModel.findByPk(id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Company not found" });
        return res.json({ status: 1, message: "Company fetched", data: toClient(row, await activeBranches([row.id])) });
    } catch (err) {
        console.error("getCompany:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST company/create  { companyName, companyCode, companyTypes[], panNo, website, remarks, isActive, branches[] }
const createCompany = async (req, res) => {
    const t = await MODELS.sequelize.transaction();
    try {
        const me = await getEmployee(req);
        if (!me) { await t.rollback(); return res.status(401).json({ status: 0, message: "Unauthorized" }); }
        if (!canEdit(me)) { await t.rollback(); return res.status(403).json({ status: 0, message: "Access denied" }); }

        const { company, branches, error } = readBody(req.body || {});
        if (error) { await t.rollback(); return res.status(400).json({ status: 0, message: error }); }
        const dup = await checkDuplicates(company, branches);
        if (dup) { await t.rollback(); return res.status(409).json({ status: 0, message: dup }); }

        const created = await CompanyModel.create({ ...company, created_by_id: me.id, status: 1 }, { transaction: t });
        await BranchModel.bulkCreate(branches.map(({ id, ...b }) => ({ ...b, companyId: created.id, created_by_id: me.id, status: 1 })), { transaction: t });
        await t.commit();

        logActivity(req, me, {
            module: "COMPANY", action: "CREATE", recordId: created.id,
            description: `Created company '${created.companyName}' (${branches.map((b) => b.city).join(", ")})`,
        });
        return res.json({ status: 1, message: "Company created", data: toClient(created, await activeBranches([created.id])) });
    } catch (err) {
        await t.rollback().catch(() => {});
        console.error("createCompany:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST company/update  { id, ...same as create }  — branches are synced (missing ones are removed)
const updateCompany = async (req, res) => {
    const t = await MODELS.sequelize.transaction();
    try {
        const me = await getEmployee(req);
        if (!me) { await t.rollback(); return res.status(401).json({ status: 0, message: "Unauthorized" }); }
        if (!canEdit(me)) { await t.rollback(); return res.status(403).json({ status: 0, message: "Access denied" }); }

        const b = req.body || {};
        const row = b.id ? await CompanyModel.findByPk(b.id) : null;
        if (!row || Number(row.status) === 2) { await t.rollback(); return res.status(404).json({ status: 0, message: "Company not found" }); }

        const { company, branches, error } = readBody(b);
        if (error) { await t.rollback(); return res.status(400).json({ status: 0, message: error }); }
        const dup = await checkDuplicates(company, branches, row.id);
        if (dup) { await t.rollback(); return res.status(409).json({ status: 0, message: dup }); }

        await row.update({ ...company, updated_by_id: me.id }, { transaction: t });

        const existing = await BranchModel.findAll({ where: { companyId: row.id, status: 1 }, transaction: t });
        const keep = new Set();
        for (const br of branches) {
            const { id, ...data } = br;
            const match = id && existing.find((e) => e.id === id);
            if (match) { await match.update({ ...data, updated_by_id: me.id }, { transaction: t }); keep.add(match.id); }
            else {
                // re-using a city that was removed earlier → bring that branch back
                const old = await BranchModel.findOne({ where: { companyId: row.id, city: data.city, status: 2 }, transaction: t });
                if (old) { await old.update({ ...data, status: 1, updated_by_id: me.id }, { transaction: t }); keep.add(old.id); }
                else { const c = await BranchModel.create({ ...data, companyId: row.id, created_by_id: me.id, status: 1 }, { transaction: t }); keep.add(c.id); }
            }
        }
        for (const e of existing) if (!keep.has(e.id)) await e.update({ status: 2, updated_by_id: me.id }, { transaction: t });
        await t.commit();

        logActivity(req, me, {
            module: "COMPANY", action: "UPDATE", recordId: row.id,
            description: `Updated company '${row.companyName}'`,
        });
        return res.json({ status: 1, message: "Company updated", data: toClient(row, await activeBranches([row.id])) });
    } catch (err) {
        await t.rollback().catch(() => {});
        console.error("updateCompany:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST company/delete  { id }  → recycle bin (status 2)
const deleteCompany = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!canEdit(me)) return res.status(403).json({ status: 0, message: "Access denied" });

        const row = req.body?.id ? await CompanyModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Company not found" });
        await row.update({ status: 2, updated_by_id: me.id });

        logActivity(req, me, { module: "COMPANY", action: "DELETE", recordId: row.id, description: `Deleted company '${row.companyName}'` });
        return res.json({ status: 1, message: "Company moved to recycle bin" });
    } catch (err) {
        console.error("deleteCompany:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getCompanies, getCompany, createCompany, updateCompany, deleteCompany, COMPANY_TYPES };
