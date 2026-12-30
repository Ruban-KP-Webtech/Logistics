"use strict";

// Masters → Custom Report (admins only)
//   A report = a data source + chosen columns + filters + date range (+ group-by / sort done on the screen).
//   Sources: export + import bookings, bills, profit per booking, leads, enquiries, quotations.
//   Every source is turned into flat rows (JSON "details" fields spread out), and the columns are worked out
//   from the data, so new booking / bill fields show up here by themselves.
//   Saved reports live in custom_reports (backend/sql/2026-12-15_custom_reports.sql).

const MODELS = require("../models");
const appUtil = require("../appUtil");
const { logActivity } = require("./activityLog.controller");

// ─── helpers ─────────────────────────────────────────────────────────────────

const getEmployee = async (req) => {
    const auth = req.headers["authorization"];
    if (!auth) return null;
    return appUtil.getEmployeeFromToken(auth);
};
const isAdmin = (me) => !!me && Number(me.is_admin) === 1;

const parse = (v, fb) => { if (v === null || v === undefined || v === "") return fb; if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return fb; } };
const obj = (v) => { const o = parse(v, {}); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; };
const arr = (v) => { const a = parse(v, []); return Array.isArray(a) ? a : []; };
const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const r2 = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const s = (v) => `${v ?? ""}`.trim();
const up = (v) => s(v).toUpperCase();
const plain = (r) => (r && typeof r.get === "function" ? r.get({ plain: true }) : { ...r });

/** "billToName" → "Bill To Name" */
const labelOf = (k) => `${k}`
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\b(Id|Lc|Fc|Cbm|Gst|Gstin|Hbl|Mbl|Sb|Be|Bl|Etd|Eta|Igm|Vgm|Awb|Hawb|Mawb|No)\b/gi, (m) => (["no"].includes(m.toLowerCase()) ? "No" : m.toUpperCase()))
    .replace(/^./, (c) => c.toUpperCase())
    .trim();

/** keys never shown (internal / huge / secret) */
const HIDDEN = new Set([
    "details", "chargeSets", "items", "containers", "invoices", "shippingBills", "billOfEntries", "emails", "history", "internalDocs",
    "transport", "transShipments", "attachments", "contacts", "parties", "rateLines", "lines", "password", "token",
    "status", "updated_by_id", "updatedAt", "updated_at", "deletedAt", "printInfo", "gstSplit", "arrivalNotice",
]);
/** a flat value for one cell: arrays of text → "A, B"; objects / arrays of objects are skipped */
const cell = (v) => {
    if (v === null || v === undefined) return undefined;
    if (v instanceof Date) return v.toISOString().slice(0, 19).replace("T", " ");
    if (Array.isArray(v)) return v.every((x) => x === null || ["string", "number", "boolean"].includes(typeof x)) ? v.filter((x) => x !== null && x !== "").join(", ") : undefined;
    if (typeof v === "object") return undefined;
    if (typeof v === "boolean") return v ? "YES" : "NO";
    return v;
};
/** spread a row's own columns + its details JSON into one flat object */
const flatten = (raw, extra = {}) => {
    const out = {};
    const d = obj(raw.details);
    for (const [k, v] of Object.entries({ ...d, ...raw })) {
        if (HIDDEN.has(k)) continue;
        if (typeof v === "string" && /^[\[{]/.test(v.trim())) continue;   // JSON text column
        const c = cell(v);
        if (c !== undefined && c !== "") out[k] = c;
    }
    if (raw.createdAt || raw.created_at) out.createdOn = cell(raw.createdAt || raw.created_at);
    return { ...out, ...extra };
};

/** employee id → "First Last" */
const employeeNames = async () => {
    const list = await MODELS.employee.findAll({ attributes: ["id", "firstname", "lastname"] });
    const m = {};
    list.forEach((e) => { m[e.id] = `${e.firstname || ""} ${e.lastname || ""}`.trim(); });
    return m;
};
const active = { status: { [MODELS.Sequelize.Op.ne]: 2 } };

// ─── rate lines (booking Rate tab) ───────────────────────────────────────────

/** INR net of a booking rate line */
const lineNet = (l) => {
    if (s(l.netAmt) !== "") return num(l.netAmt);
    const ex = up(l.currency || "INR") === "INR" ? 1 : (num(l.exchangeRate) || 1);
    return num(l.ratePerUnit) * (num(l.noOfUnits) || 0) * ex;
};
const sumSide = (cs, side) => {
    let t = 0;
    for (const party of ["FFR", "CHA"]) arr(obj(cs)[party]?.[side]).forEach((l) => { t += lineNet(l); });
    return r2(t);
};

// ─── sources ─────────────────────────────────────────────────────────────────

const bookingsOf = async (Model, module) => (await Model.findAll({ where: active, order: [["id", "DESC"]], limit: 10000 })).map(plain)
    .map((b) => flatten(b, { module, containerCount: arr(b.containers).length || undefined }));

const SOURCES = {
    bookings: {
        label: "Bookings (Export + Import)",
        dateFields: ["bookingDate", "createdOn"],
        load: async () => {
            const [e, i] = await Promise.all([bookingsOf(MODELS.expBooking, "EXPORT"), bookingsOf(MODELS.impBooking, "IMPORT")]);
            return [...e, ...i];
        },
        first: ["module", "bookingNo", "bookingDate", "bookingStatus", "shipmentType", "bookingParty", "shipper", "consignee", "originPort", "destinationPort"],
    },
    bills: {
        label: "Bills (Sales + Purchase)",
        dateFields: ["billDate", "createdOn"],
        load: async () => {
            // the booking's sales contact → employee-wise sales
            const sc = {};
            for (const [Model, mod] of [[MODELS.expBooking, "EXP"], [MODELS.impBooking, "IMP"]]) {
                (await Model.findAll()).map(plain).forEach((bk) => { sc[`${mod}:${bk.id}`] = obj(bk.details).salesContact || bk.salesContact || ""; });
            }
            return (await MODELS.expBill.findAll({ where: active, order: [["id", "DESC"]], limit: 10000 })).map(plain).map((b) => {
            const g = obj(obj(b.details).gstSplit);
            return flatten(b, {
                salesContact: sc[`${b.bookingModule || "EXP"}:${b.bookingId}`] || undefined,
                module: b.bookingModule === "IMP" ? "IMPORT" : "EXPORT",
                partyName: b.billKind === "PURCHASE" ? b.billFromName : b.billToName,
                cgst: g.cgst ?? undefined, sgst: g.sgst ?? undefined, igst: g.igst ?? undefined,
                lineCount: arr(b.items).length,
            });
            });
        },
        first: ["module", "billKind", "billNo", "billDate", "billStatus", "billType", "partyName", "bookingNo", "netAmount", "gstAmount", "totalAmount"],
    },
    profit: {
        label: "Profit per Booking",
        dateFields: ["bookingDate"],
        load: async () => {
            const bills = (await MODELS.expBill.findAll({ where: { ...active, billStatus: ["FINAL_BILL", "PRINTED_BILL"] } })).map(plain);
            const billed = {};
            bills.forEach((b) => {
                const k = `${b.bookingModule || "EXP"}:${b.bookingId}`;
                billed[k] = billed[k] || { sales: 0, purchase: 0 };
                billed[k][b.billKind === "PURCHASE" ? "purchase" : "sales"] += num(b.netAmount);
            });
            const rows = [];
            for (const [Model, mod, label] of [[MODELS.expBooking, "EXP", "EXPORT"], [MODELS.impBooking, "IMP", "IMPORT"]]) {
                const list = (await Model.findAll({ where: active, order: [["id", "DESC"]], limit: 10000 })).map(plain);
                list.forEach((b) => {
                    const d = obj(b.details);
                    const sell = sumSide(b.chargeSets, "SELLING"), buy = sumSide(b.chargeSets, "PURCHASE"), prov = sumSide(b.chargeSets, "PROVISIONAL");
                    const bl = billed[`${mod}:${b.id}`] || { sales: 0, purchase: 0 };
                    rows.push({
                        module: label, bookingNo: b.bookingNo || `DRAFT #${b.id}`, bookingDate: b.bookingDate, bookingStatus: b.bookingStatus,
                        shipmentType: b.shipmentType, bookingParty: b.bookingParty, shipper: b.shipper, consignee: b.consignee,
                        salesContact: d.salesContact || b.salesContact || "", created_by_id: b.created_by_id, originPort: b.originPort, destinationPort: b.destinationPort,
                        sellingRates: sell, purchaseRates: buy, provisionalRates: prov,
                        margin: r2(sell - buy), marginPct: sell ? r2(((sell - buy) / sell) * 100) : 0,
                        billedSales: r2(bl.sales), billedPurchase: r2(bl.purchase), billedMargin: r2(bl.sales - bl.purchase),
                        unbilledSales: r2(sell - bl.sales),
                    });
                });
            }
            return rows;
        },
        first: ["module", "bookingNo", "bookingDate", "bookingParty", "shipmentType", "sellingRates", "purchaseRates", "margin", "marginPct", "billedSales", "billedPurchase", "billedMargin"],
        types: { sellingRates: "number", purchaseRates: "number", provisionalRates: "number", margin: "number", marginPct: "number",
                 billedSales: "number", billedPurchase: "number", billedMargin: "number", unbilledSales: "number" },
        labels: { marginPct: "Margin %", sellingRates: "Selling (INR)", purchaseRates: "Purchase (INR)", provisionalRates: "Provisional (INR)",
                  margin: "Margin (INR)", billedSales: "Billed Sales", billedPurchase: "Billed Purchase", billedMargin: "Billed Margin", unbilledSales: "Not Yet Billed" },
    },
    leads: {
        label: "Leads",
        dateFields: ["createdOn", "nextFollowupDate"],
        load: async () => (await MODELS.lead.findAll({ where: active, order: [["id", "DESC"]], limit: 10000 })).map(plain)
            .map((l) => flatten(l, { contactCount: arr(l.contacts).length || undefined })),
        first: ["companyName", "prospect", "leadSource", "salesContact", "city", "state", "country", "nextFollowupDate", "createdOn"],
    },
    enquiries: {
        label: "Enquiries",
        dateFields: ["createdOn"],
        load: async () => (await MODELS.enquiry.findAll({ where: active, order: [["id", "DESC"]], limit: 10000 })).map(plain).map((e) => flatten(e)),
        first: ["enquiryNo", "enquiryDate", "company", "enquiryStatus", "shipmentType", "originPort", "destinationPort", "salesContact", "createdOn"],
    },
    quotations: {
        label: "Quotations",
        dateFields: ["quotationDate", "createdOn"],
        load: async () => {
            const versions = MODELS.quotationVersion ? (await MODELS.quotationVersion.findAll({ attributes: ["quotationId"] })).map(plain) : [];
            const count = {};
            versions.forEach((v) => { count[v.quotationId] = (count[v.quotationId] || 0) + 1; });
            return (await MODELS.quotation.findAll({ where: active, order: [["id", "DESC"]], limit: 10000 })).map(plain)
                .map((q) => flatten(q, { versionCount: count[q.id] || 0 }));
        },
        first: ["quotationNo", "quotationDate", "company", "quotationStatus", "shipmentType", "originPort", "destinationPort", "salesContact", "versionCount"],
    },
};

// rows per source, kept for a minute (the builder runs the same source many times while you set it up)
const cache = {};
const rowsOf = async (key) => {
    const c = cache[key];
    if (c && Date.now() - c.at < 60 * 1000) return c.rows;
    const names = await employeeNames();
    const rows = (await SOURCES[key].load()).map((r) => {
        if (r.created_by_id !== undefined) { r.createdBy = names[r.created_by_id] || ""; delete r.created_by_id; }
        // Employee = the sales contact, else whoever created the record (for employee-wise reports)
        r.employee = s(r.salesContact) || s(r.createdBy) || "";
        return r;
    });
    cache[key] = { at: Date.now(), rows };
    return rows;
};

/** number / date / text for each key, from the data */
const NOT_NUMBER = /(phone|mobile|pin|code|^id$|Id$|No$|number|gstin|year|seq)/i;
const columnsOf = (key, rows) => {
    const src = SOURCES[key];
    const seen = new Map();
    rows.forEach((r) => Object.keys(r).forEach((k) => { if (!seen.has(k)) seen.set(k, []); const l = seen.get(k); if (l.length < 50 && s(r[k]) !== "") l.push(r[k]); }));
    const cols = [...seen.entries()].map(([k, vals]) => {
        let type = (src.types || {})[k];
        if (!type) {
            if (vals.length && vals.every((v) => /^\d{4}-\d{2}-\d{2}/.test(`${v}`))) type = "date";
            else if (!NOT_NUMBER.test(k) && vals.length && vals.every((v) => typeof v === "number" || /^-?\d+(\.\d+)?$/.test(`${v}`.trim()))) type = "number";
            else type = "text";
        }
        const label = k === "employee" ? "Employee" : ((src.labels || {})[k] || labelOf(k));
        return { key: k, label, type, count: vals.length };
    });
    const order = [...(src.first || []), "employee"];
    cols.sort((a, b) => {
        const ia = order.indexOf(a.key), ib = order.indexOf(b.key);
        if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
        return a.label.localeCompare(b.label);
    });
    return cols;
};

// ─── filtering ───────────────────────────────────────────────────────────────

const OPS = ["contains", "equals", "notEquals", "startsWith", "gt", "gte", "lt", "lte", "between", "in", "empty", "notEmpty"];
const passes = (row, f, type) => {
    const raw = row[f.field];
    const v = s(raw), q = s(f.value);
    const asNum = type === "number", asDate = type === "date";
    const cmp = (a, b) => (asNum ? num(a) - num(b) : `${a}`.slice(0, asDate ? 10 : undefined).localeCompare(`${b}`.slice(0, asDate ? 10 : undefined)));
    switch (f.op) {
        case "empty":      return v === "";
        case "notEmpty":   return v !== "";
        case "contains":   return up(v).includes(up(q));
        case "startsWith": return up(v).startsWith(up(q));
        case "equals":     return asNum ? num(v) === num(q) : up(v) === up(q);
        case "notEquals":  return asNum ? num(v) !== num(q) : up(v) !== up(q);
        case "in":         return q.split(",").map(up).filter(Boolean).includes(up(v));
        case "gt":         return v !== "" && cmp(v, q) > 0;
        case "gte":        return v !== "" && cmp(v, q) >= 0;
        case "lt":         return v !== "" && cmp(v, q) < 0;
        case "lte":        return v !== "" && cmp(v, q) <= 0;
        case "between":    return v !== "" && cmp(v, q) >= 0 && cmp(v, s(f.value2)) <= 0;
        default:           return true;
    }
};

const EMP_KEYS = ["employee", "salesContact", "customerCare", "createdBy", "salesPerson", "assignedTo"];

// ─── endpoints ───────────────────────────────────────────────────────────────

const guard = async (req, res) => {
    const me = await getEmployee(req);
    if (!me) { res.status(401).json({ status: 0, message: "Unauthorized" }); return null; }
    if (!isAdmin(me)) { res.status(403).json({ status: 0, message: "Custom reports are for admins only" }); return null; }
    return me;
};

// POST report/sources  → [{ key, label, dateFields }]
const getSources = async (req, res) => {
    try {
        if (!(await guard(req, res))) return;
        return res.json({ status: 1, data: Object.entries(SOURCES).map(([key, v]) => ({ key, label: v.label, dateFields: v.dateFields })) });
    } catch (err) {
        console.error("report.getSources:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST report/employees  → [{ id, name }] (the Employee picker)
const getEmployees = async (req, res) => {
    try {
        if (!(await guard(req, res))) return;
        const list = await MODELS.employee.findAll({ where: active, attributes: ["id", "firstname", "lastname"], order: [["firstname", "ASC"]] });
        return res.json({ status: 1, data: list.map((e) => ({ id: e.id, name: `${e.firstname || ""} ${e.lastname || ""}`.trim() })).filter((e) => e.name) });
    } catch (err) {
        console.error("report.getEmployees:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST report/columns  { source }  → [{ key, label, type, count }]
const getColumns = async (req, res) => {
    try {
        if (!(await guard(req, res))) return;
        const key = req.body?.source;
        if (!SOURCES[key]) return res.status(400).json({ status: 0, message: "Pick a data source" });
        if (req.body?.refresh) delete cache[key];
        return res.json({ status: 1, data: columnsOf(key, await rowsOf(key)) });
    } catch (err) {
        console.error("report.getColumns:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST report/run  { source, columns: [keys], filters: [{ field, op, value, value2 }], dateField, dateFrom, dateTo, refresh }
//   → { columns: [{ key, label, type }], rows (only the chosen columns), total, truncated }
const runReport = async (req, res) => {
    try {
        const me = await guard(req, res);
        if (!me) return;
        const b = req.body || {};
        if (!SOURCES[b.source]) return res.status(400).json({ status: 0, message: "Pick a data source" });
        if (b.refresh) delete cache[b.source];
        const all = await rowsOf(b.source);
        const cols = columnsOf(b.source, all);
        const typeOf = Object.fromEntries(cols.map((c) => [c.key, c.type]));

        let rows = all;
        if (b.dateField && (b.dateFrom || b.dateTo)) {
            rows = rows.filter((r) => {
                const d = s(r[b.dateField]).slice(0, 10);
                if (!d) return false;
                if (b.dateFrom && d < b.dateFrom) return false;
                if (b.dateTo && d > b.dateTo) return false;
                return true;
            });
        }
        // employee-wise: rows where the employee is the sales contact, customer care or creator
        if (s(b.employee)) {
            const who = up(b.employee);
            rows = rows.filter((r) => EMP_KEYS.some((k) => up(r[k]) === who));
        }
        for (const f of Array.isArray(b.filters) ? b.filters : []) {
            if (!f?.field || !OPS.includes(f.op)) continue;
            if (!["empty", "notEmpty"].includes(f.op) && s(f.value) === "") continue;   // half-filled filter → ignored
            rows = rows.filter((r) => passes(r, f, typeOf[f.field]));
        }

        const keys = (Array.isArray(b.columns) && b.columns.length ? b.columns : cols.slice(0, 10).map((c) => c.key)).filter((k) => typeOf[k]);
        const total = rows.length, LIMIT = 5000;
        const out = rows.slice(0, LIMIT).map((r) => Object.fromEntries(keys.map((k) => [k, r[k] ?? ""])));

        logActivity(req, me, { module: "REPORT", action: "VIEW", recordId: 0, description: `Ran custom report on ${SOURCES[b.source].label} (${total} rows)` });
        return res.json({
            status: 1, message: `${total} row${total === 1 ? "" : "s"}`,
            data: { columns: keys.map((k) => cols.find((c) => c.key === k)), rows: out, total, truncated: total > LIMIT },
        });
    } catch (err) {
        console.error("report.runReport:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ─── saved reports ───────────────────────────────────────────────────────────

const ReportModel = MODELS.customReport;

// POST report/list  → saved reports
const listReports = async (req, res) => {
    try {
        if (!(await guard(req, res))) return;
        const rows = await ReportModel.findAll({ where: { status: 1 }, order: [["name", "ASC"]] });
        return res.json({ status: 1, data: rows.map((r) => ({ ...plain(r), config: obj(r.config) })) });
    } catch (err) {
        console.error("report.listReports:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST report/save  { id?, name, source, config }  — id → overwrite that report, no id → new
const saveReport = async (req, res) => {
    try {
        const me = await guard(req, res);
        if (!me) return;
        const b = req.body || {};
        const name = s(b.name);
        if (!name) return res.status(400).json({ status: 0, message: "Give the report a name" });
        if (!SOURCES[b.source]) return res.status(400).json({ status: 0, message: "Pick a data source" });
        const clash = await ReportModel.findOne({ where: { name, status: 1 } });
        if (clash && Number(clash.id) !== Number(b.id || 0)) return res.status(409).json({ status: 0, message: `A report named "${name}" already exists` });
        const data = { name, source: b.source, config: JSON.stringify(b.config || {}), updated_by_id: me.id };
        let row;
        if (b.id) {
            row = await ReportModel.findByPk(b.id);
            if (!row || Number(row.status) !== 1) return res.status(404).json({ status: 0, message: "Report not found" });
            await row.update(data);
        } else {
            row = await ReportModel.create({ ...data, created_by_id: me.id, status: 1 });
        }
        logActivity(req, me, { module: "REPORT", action: b.id ? "UPDATE" : "CREATE", recordId: row.id, description: `Saved custom report "${name}"` });
        return res.json({ status: 1, message: `Report "${name}" saved`, data: { ...plain(row), config: obj(row.config) } });
    } catch (err) {
        console.error("report.saveReport:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST report/delete  { id }
const deleteReport = async (req, res) => {
    try {
        const me = await guard(req, res);
        if (!me) return;
        const row = req.body?.id ? await ReportModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) !== 1) return res.status(404).json({ status: 0, message: "Report not found" });
        await row.update({ status: 2, updated_by_id: me.id });
        logActivity(req, me, { module: "REPORT", action: "DELETE", recordId: row.id, description: `Deleted custom report "${row.name}"` });
        return res.json({ status: 1, message: `Report "${row.name}" deleted` });
    } catch (err) {
        console.error("report.deleteReport:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getSources, getEmployees, getColumns, runReport, listReports, saveReport, deleteReport };
