// expContract.controller.js — Export → Contract (rate contracts valid from … to …)
//
//   POST expContract/getContracts  { search?, validity? (ACTIVE|UPCOMING|EXPIRED), shipmentType? }
//   POST expContract/create        { contractName, company, shipmentType, originPort, destinationPort, liner,
//                                    validFrom, validTo, remarks, lines[] }
//   POST expContract/update        { id, …same fields }
//   POST expContract/delete        { id }                       (soft delete)
//   POST expContract/forQuotation  { company, shipmentType, originPort, destinationPort, date, all? }
//        → contracts valid on `date` (validFrom ≤ date ≤ validTo) that fit the quotation.
//          A blank company / shipment type / port on the contract means "any".
//          all = true skips the customer / route match (date still applies).

const Sequelize = require("sequelize");
const MODELS    = require("../models");
const appUtil   = require("../appUtil");
const { logActivity } = require("./activityLog.controller");

const Op            = Sequelize.Op;
const ContractModel = MODELS.expContract;

const getEmployee = async (req) => {
    const auth = req.headers.authorization;
    if (!auth) return null;
    return await appUtil.getEmployeeFromToken(auth) || null;
};
const perms = (e) => {
    let p = e?.permissions || e?.permission || {};
    if (typeof p === "string") { try { p = JSON.parse(p); } catch { p = {}; } }
    return p;
};
const can = (e, ...keys) => !!e && (Number(e.is_admin) === 1 || keys.some((k) => perms(e)?.[k] === true || perms(e)?.[k]?.view === true));

const s   = (v) => (v === null || v === undefined) ? "" : `${v}`.trim();
const up  = (v) => s(v).toUpperCase();
const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const arr = (v) => {
    if (Array.isArray(v)) return v;
    if (typeof v === "string") { try { const x = JSON.parse(v || "[]"); return Array.isArray(x) ? x : []; } catch { return []; } }
    return [];
};
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(s(v)) && !isNaN(new Date(s(v)).getTime());
/** today's date in India (the server may run in UTC) */
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

const validityOf = (c, today = todayIST()) => {
    const from = s(c.validFrom).slice(0, 10), to = s(c.validTo).slice(0, 10);
    if (today < from) return "UPCOMING";
    if (today > to)   return "EXPIRED";
    return "ACTIVE";
};

const UNITS = ["CONTAINER", "Shipment", "BL", "KGS", "CBM", "CUBIC METER", "Pieces", "No's", "Pallet"];

const cleanLine = (l) => ({
    categoryType:      up(l.categoryType),
    chargeTypeId:      l.chargeTypeId ? Number(l.chargeTypeId) || null : null,
    chargeType:        s(l.chargeType),
    chargeDescription: s(l.chargeDescription),
    unit:              s(l.unit) || "CONTAINER",
    containerType:     up(l.containerType),
    currency:          up(l.currency) || "INR",
    buyingRate:        num(l.buyingRate),
    sellingRate:       num(l.sellingRate),
    gst:               l.gst === undefined ? true : !!l.gst,
    gstPer:            l.gst === false ? 0 : num(l.gstPer ?? 18),
    remarks:           s(l.remarks),
});

const toClient = (row) => {
    const j = row.toJSON ? row.toJSON() : { ...row };
    j.lines = arr(j.lines);
    j.validity = validityOf(j);
    j.createdByName = j.createdBy ? `${j.createdBy.firstname || ""} ${j.createdBy.lastname || ""}`.trim() : "";
    delete j.createdBy;
    return j;
};

/** checks + tidies the body; returns { data } or { error } */
const readBody = (b, isCreate) => {
    const data = {};
    ["contractName", "remarks"].forEach((k) => { if (b[k] !== undefined) data[k] = s(b[k]) || null; });
    ["company", "shipmentType", "originPort", "destinationPort", "liner"].forEach((k) => { if (b[k] !== undefined) data[k] = up(b[k]) || null; });
    if (isCreate || b.validFrom !== undefined) {
        if (!isDate(b.validFrom)) return { error: "Valid From date is required" };
        data.validFrom = s(b.validFrom);
    }
    if (isCreate || b.validTo !== undefined) {
        if (!isDate(b.validTo)) return { error: "Valid To date is required" };
        data.validTo = s(b.validTo);
    }
    if (isCreate || b.lines !== undefined) {
        const lines = arr(b.lines).map(cleanLine).filter((l) => l.chargeType || l.chargeDescription);
        if (!lines.length) return { error: "Add at least one rate line" };
        const bad = lines.findIndex((l) => !l.chargeType);
        if (bad >= 0) return { error: `Line ${bad + 1}: Charge Type is required` };
        data.lines = lines;
    }
    return { data };
};

/** EXP-CON-00001 … for export contracts, IMP-CON-00001 … for import ones */
const nextContractNo = async (shipmentType) => {
    const pre = `${shipmentType || ""}`.toUpperCase().includes("IMP") ? "IMP-CON-" : "EXP-CON-";
    const last = await ContractModel.findOne({ where: { contractNo: { [Op.like]: `${pre}%` } }, order: [["id", "DESC"]], attributes: ["contractNo"] });
    const n = last ? parseInt(`${last.contractNo}`.replace(/\D/g, ""), 10) || 0 : 0;
    return `${pre}${String(n + 1).padStart(5, "0")}`;
};

const include = [{ model: MODELS.employee, as: "createdBy", attributes: ["firstname", "lastname"], required: false }];

// ─────────────────────────────────────────────────────────────────────────────

const getContracts = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-contract", "imp-contract", "quotation")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { search, validity, shipmentType, module: mod } = req.body || {};
        const where = { status: 1 };
        if (s(shipmentType)) where.shipmentType = up(shipmentType);
        // Export → Contract lists EXP_* types, Import → Contract IMP lists IMP_* types (same table)
        // (a contract without a shipment type applies to any, so it shows on both)
        else if (up(mod) === "IMP" || up(mod) === "EXP") {
            const side = up(mod) === "IMP" ? { [Op.like]: "%IMP%" } : { [Op.notLike]: "%IMP%" };
            where[Op.and] = [{ [Op.or]: [{ shipmentType: null }, { shipmentType: "" }, { shipmentType: side }] }];
        }
        if (s(search)) {
            const q = `%${s(search)}%`;
            where[Op.or] = [{ contractNo: { [Op.like]: q } }, { contractName: { [Op.like]: q } }, { company: { [Op.like]: q } },
                            { originPort: { [Op.like]: q } }, { destinationPort: { [Op.like]: q } }];
        }
        const today = todayIST();
        if (validity === "ACTIVE")   Object.assign(where, { validFrom: { [Op.lte]: today }, validTo: { [Op.gte]: today } });
        if (validity === "UPCOMING") where.validFrom = { [Op.gt]: today };
        if (validity === "EXPIRED")  where.validTo = { [Op.lt]: today };

        const rows = await ContractModel.findAll({ where, include, order: [["validTo", "DESC"], ["id", "DESC"]] });
        return res.json({ status: 1, message: "Contracts fetched", data: rows.map(toClient), today, units: UNITS });
    } catch (err) {
        console.error("getContracts:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createContract = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        // billing users can also save a bill's rates as a contract (Billing → SAVE AS CONTRACT)
        if (!can(me, "exp-contract", "imp-contract", "exp-billing", "imp-billing")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { data, error } = readBody(req.body || {}, true);
        if (error) return res.status(400).json({ status: 0, message: error });
        if (data.validTo < data.validFrom) return res.status(400).json({ status: 0, message: "Valid To must be on or after Valid From" });

        data.contractNo = await nextContractNo(data.shipmentType);
        data.created_by_id = me.id;
        data.status = 1;
        const row = await ContractModel.create(data);

        await logActivity(req, me, { module: "EXP_CONTRACT", action: "CREATE", recordId: row.id,
            description: `Created contract ${row.contractNo}${row.company ? ` — ${row.company}` : ""} (${data.validFrom} to ${data.validTo}, ${data.lines.length} rate lines)` });
        return res.json({ status: 1, message: `Contract ${row.contractNo} created`, data: toClient(row) });
    } catch (err) {
        console.error("createContract:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const updateContract = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-contract", "imp-contract")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        const row = b.id ? await ContractModel.findByPk(b.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Contract not found" });

        const { data, error } = readBody(b, false);
        if (error) return res.status(400).json({ status: 0, message: error });
        const from = data.validFrom || s(row.validFrom), to = data.validTo || s(row.validTo);
        if (to < from) return res.status(400).json({ status: 0, message: "Valid To must be on or after Valid From" });

        data.updated_by_id = me.id;
        await row.update(data);
        await logActivity(req, me, { module: "EXP_CONTRACT", action: "UPDATE", recordId: row.id,
            description: `Updated contract ${row.contractNo} (${from} to ${to})` });
        return res.json({ status: 1, message: `Contract ${row.contractNo} updated`, data: toClient(row) });
    } catch (err) {
        console.error("updateContract:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const deleteContract = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-contract", "imp-contract")) return res.status(403).json({ status: 0, message: "Access denied" });

        const row = req.body?.id ? await ContractModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Contract not found" });
        await row.update({ status: 2, updated_by_id: me.id });
        await logActivity(req, me, { module: "EXP_CONTRACT", action: "DELETE", recordId: row.id, description: `Deleted contract ${row.contractNo}` });
        return res.json({ status: 1, message: `Contract ${row.contractNo} deleted` });
    } catch (err) {
        console.error("deleteContract:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

/** contracts the quotation version can take rates from */
const forQuotation = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "quotation", "exp-contract", "imp-contract")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        const date = isDate(b.date) ? s(b.date) : todayIST();
        const rows = await ContractModel.findAll({
            where: { status: 1, validFrom: { [Op.lte]: date }, validTo: { [Op.gte]: date } },
            include, order: [["validTo", "ASC"]],
        });

        const company = up(b.company), st = up(b.shipmentType), pol = up(b.originPort), pod = up(b.destinationPort);
        const fits = (c) => {
            const blankOr = (v, want) => !s(v) || !want || up(v) === want;
            return blankOr(c.company, company) && blankOr(c.shipmentType, st) && blankOr(c.originPort, pol) && blankOr(c.destinationPort, pod);
        };
        let list = rows.map(toClient);
        if (!b.all) list = list.filter(fits);
        // the customer's own contracts first, then the general ones
        list.sort((a, c) => (c.company === company ? 1 : 0) - (a.company === company ? 1 : 0));

        // how many contracts exist for this date in total (so the screen can offer "show all")
        return res.json({ status: 1, message: "Contracts fetched", data: list, date, totalOnDate: rows.length });
    } catch (err) {
        console.error("forQuotation:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

/**
 * POST expContract/ratesFor  { company, shipmentType, originPort, destinationPort, date, chargeType? }
 *   → the contract rate lines that apply on `date` to this company and route, flattened:
 *     [{ contractId, contractNo, contractName, company, specific, validFrom, validTo,
 *        chargeTypeId, chargeType, unit, containerType, currency, buyingRate, sellingRate, gst, gstPer }]
 *   The company's own contracts come first, then the "any customer" ones.
 *   Used by the rate lines of quotations and export / import bookings (auto-fill the contracted rate).
 */
const ratesFor = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const b = req.body || {};
        const date = isDate(b.date) ? s(b.date).slice(0, 10) : todayIST();
        const company = up(b.company), st = up(b.shipmentType), pol = up(b.originPort), pod = up(b.destinationPort);
        const rows = await ContractModel.findAll({
            where: { status: 1, validFrom: { [Op.lte]: date }, validTo: { [Op.gte]: date } },
            order: [["validTo", "ASC"], ["id", "DESC"]],
        });
        const blankOr = (v, want) => !s(v) || !want || up(v) === want;
        // a contract for a named customer only applies to that customer
        const fits = (c) => (!s(c.company) || up(c.company) === company)
            && blankOr(c.shipmentType, st) && blankOr(c.originPort, pol) && blankOr(c.destinationPort, pod);

        const want = up(b.chargeType);
        const out = [];
        rows.map(toClient).filter(fits)
            .sort((a, c) => (s(c.company) ? 1 : 0) - (s(a.company) ? 1 : 0))
            .forEach((c) => arr(c.lines).forEach((l) => {
                if (want && up(l.chargeType) !== want) return;
                out.push({
                    contractId: c.id, contractNo: c.contractNo, contractName: c.contractName || "", company: c.company || "",
                    specific: !!s(c.company), validFrom: c.validFrom, validTo: c.validTo,
                    chargeTypeId: l.chargeTypeId || null, chargeType: l.chargeType, chargeDescription: l.chargeDescription || "",
                    categoryType: l.categoryType || "", unit: l.unit || "", containerType: l.containerType || "",
                    currency: l.currency || "INR", buyingRate: num(l.buyingRate), sellingRate: num(l.sellingRate),
                    gst: l.gst !== false, gstPer: l.gst === false ? 0 : num(l.gstPer), remarks: l.remarks || "",
                });
            }));
        return res.json({ status: 1, message: "Contract rates fetched", data: out, date });
    } catch (err) {
        console.error("ratesFor:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getContracts, createContract, updateContract, deleteContract, forQuotation, ratesFor };
