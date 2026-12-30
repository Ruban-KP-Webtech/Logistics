// port.controller.js — Ports / locations for the Origin / Destination / POL / POD dropdowns
//
//   Data source: UN/LOCODE through the FreightUtils API (https://www.freightutils.com/api-docs).
//   Key: backend .env → FREIGHTUTILS_API_KEY=xxxx   (optional FREIGHTUTILS_DAILY_LIMIT, default 90)
//
//   How a search works (port/search):
//     1. look in our own `ports` table first;
//     2. too few matches → ask FreightUtils once, save what it returns, answer from the table again.
//   So every port is fetched from the API only once; after that it is served from our database.
//   The same search text is not sent to the API again for 24 h, and the daily call count is capped
//   below the free plan's 100 calls/day.
//
//   POST port/search  { q, mode?: 'sea' | 'air', limit? }  → [{ id, locode, name, countryName, functions, label }]
//   POST port/used    { id }                               → bumps usageCount (most used ports listed first)
//   POST port/list    { search?, includeInactive? }        → Masters → Ports
//   POST port/create  { name, locode?, country?, countryName?, functions? }
//   POST port/update  { id, …same fields, status? }
//   POST port/delete  { id }                                (soft delete)

const axios     = require("axios");
const Sequelize = require("sequelize");
const MODELS    = require("../models");
const appUtil   = require("../appUtil");

const Op        = Sequelize.Op;
const PortModel = MODELS.port;

const API_URL   = () => process.env.FREIGHTUTILS_API_URL || "https://www.freightutils.com/api/unlocode";
const DAY_LIMIT = () => parseInt(process.env.FREIGHTUTILS_DAILY_LIMIT, 10) || 90;

// ── auth helpers (same as the other controllers) ──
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
const can = (e, key) => !!e && (Number(e.is_admin) === 1 || perms(e)?.[key] === true || perms(e)?.[key]?.view === true);

const s  = (v) => (v === null || v === undefined) ? "" : `${v}`.trim();
const up = (v) => s(v).toUpperCase();

// ── country code → name (IN → INDIA) ──
let regionNames = null;
try { regionNames = new Intl.DisplayNames(["en"], { type: "region" }); } catch { regionNames = null; }
const countryNameOf = (code) => {
    const c = up(code);
    if (!c) return "";
    try { return up(regionNames?.of(c) || c); } catch { return c; }
};

/** "CHENNAI(INMAA),INDIA" — the format the bookings already use */
const labelOf = (p) => {
    const name = up(p.name), code = up(p.locode), country = up(p.countryName || countryNameOf(p.country));
    return `${name}${code ? `(${code})` : ""}${country ? `,${country}` : ""}`;
};
/**
 * Airport label for AIR shipments: "CHENNAI(MAA),INDIA" — the 3-letter airport code instead of the
 * 5-letter UN/LOCODE (the last 3 letters of a UN/LOCODE are the IATA city / airport code: INMAA → MAA,
 * UZTAS → TAS, AEDXB → DXB).
 */
const iataOf = (p) => { const c = up(p.locode); return /^[A-Z]{2}[A-Z0-9]{3}$/.test(c) ? c.slice(2) : ""; };
const airLabelOf = (p) => {
    const name = up(p.name), code = iataOf(p), country = up(p.countryName || countryNameOf(p.country));
    return `${name}${code ? `(${code})` : ""}${country ? `,${country}` : ""}`;
};
const toClient = (p, mode = "") => {
    const j = p.toJSON ? p.toJSON() : p;
    return { id: j.id, locode: j.locode, name: j.name, country: j.country, countryName: j.countryName,
             subdivision: j.subdivision, functions: j.functions || "", source: j.source, status: j.status,
             usageCount: j.usageCount, iata: iataOf(j), label: mode === "air" ? airLabelOf(j) : labelOf(j) };
};

// ── API budget + "already asked" memory (kept in memory; resets when the server restarts) ──
const asked = new Map();                 // "sea|chen" → { at, complete }
let callDay = "", callCount = 0;
const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const DAY_MS = 24 * 3600 * 1000;

/** true when this text (or a shorter start of it that returned everything) was asked in the last 24 h */
const alreadyAsked = (mode, q) => {
    const key = q.toLowerCase();
    for (let n = key.length; n >= 3; n--) {
        const hit = asked.get(`${mode}|${key.slice(0, n)}`);
        if (!hit) continue;
        const age = Date.now() - hit.at;
        // an empty answer is only remembered for that exact text, for 1 hour
        if (hit.count === 0) { if (n === key.length && age < 3600 * 1000) return true; continue; }
        if (age < DAY_MS && (n === key.length || hit.complete)) return true;
    }
    return false;
};

/** FreightUtils returns the code as `code` ("INMAA"); older docs show `locode`; else country + location_code */
const codeOf = (r) => up(r?.locode || r?.code || (r?.country && r?.location_code ? `${r.country}${r.location_code}` : "")).replace(/\s+/g, "");

/** ask FreightUtils; returns { saved, error } */
const fetchFromApi = async (q, mode) => {
    const key = process.env.FREIGHTUTILS_API_KEY;
    if (!key) return { saved: 0, error: "FREIGHTUTILS_API_KEY is not set in backend .env" };
    if (callDay !== today()) { callDay = today(); callCount = 0; }
    if (callCount >= DAY_LIMIT()) return { saved: 0, error: `Daily port API limit (${DAY_LIMIT()}) reached — showing saved ports only` };

    // one GET to FreightUtils → array of UN/LOCODE records
    const call = async (params) => {
        if (callCount >= DAY_LIMIT()) throw new Error(`Daily port API limit (${DAY_LIMIT()}) reached — showing saved ports only`);
        callCount++;
        let r;
        try {
            r = await axios.get(API_URL(), { params, headers: { "X-API-Key": key, Accept: "application/json" }, timeout: 8000 });
        } catch (err) {
            const msg = err.response?.data?.error || err.response?.data?.message || err.message;
            console.error(`[port API] ${JSON.stringify(params)} → HTTP ${err.response?.status || "-"} ${msg}`);
            throw new Error(`Port API: ${msg}`);
        }
        const d = r.data || {};
        const list = Array.isArray(d.results) ? d.results : Array.isArray(d.data) ? d.data : Array.isArray(d) ? d
                   : (d.locode || d.code) && d.name ? [d] : d.result ? [d.result] : [];
        console.log(`[port API] ${JSON.stringify(params)} → HTTP ${r.status}, ${list.length} result(s)` +
                    (list.length ? `, first: ${codeOf(list[0])} ${list[0].name}` : `, body: ${JSON.stringify(d).slice(0, 300)}`));
        return list;
    };

    // search by name first; a 5-character text with no name match may be a UN/LOCODE (INMAA) → exact code lookup
    const looksLikeCode = /^[A-Z]{2}[A-Z0-9]{3}$/.test(up(q));
    const nameParams = { q: q.toLowerCase(), limit: 50 };
    if (mode === "air") nameParams.function = "airport";
    let rows = [];
    try {
        rows = await call(nameParams);
        if (looksLikeCode && !rows.some((x) => codeOf(x) === up(q))) rows = rows.concat(await call({ code: up(q) }));
    } catch (err) {
        return { saved: 0, error: err.message };
    }
    asked.set(`${mode}|${q.toLowerCase()}`, { at: Date.now(), count: rows.length, complete: rows.length < 50 });

    let saved = 0;
    for (const r of rows) {
        const locode = codeOf(r);
        if (!locode || !s(r.name) || r.entry_status === "deleted" || r.change_indicator === "X") continue;
        const fields = {
            name: up(r.name).replace(/\s*\(EX[ .][^)]*\)/g, "").trim(),   // "CHENNAI (EX MADRAS)" → "CHENNAI"
            country: up(r.country) || locode.slice(0, 2),
            countryName: countryNameOf(r.country || locode.slice(0, 2)),
            subdivision: up(r.subdivision) || null,
            functions: Array.isArray(r.functions) ? r.functions.join(",") : s(r.functions) || null,
            lat: r.coordinates?.lat ?? null,
            lon: r.coordinates?.lon ?? null,
        };
        const have = await PortModel.findOne({ where: { locode } });
        if (!have) { await PortModel.create({ locode, ...fields, source: "UNLOCODE", status: 1 }); saved++; }
        else if (have.source !== "MANUAL") await have.update(fields);     // a hand-edited port keeps its edits
    }
    return { saved, error: null };
};

/** matches from our own table, best first */
const searchLocal = async (q, mode, limit) => {
    const Q = up(q);
    const where = { status: 1 };
    if (Q) {
        const code = (Q.match(/\(([A-Z0-9]{5})\)/) || [])[1];       // a full label was typed / pasted
        const air3 = mode === "air" ? (Q.match(/\(([A-Z0-9]{3})\)/) || [])[1] : null;   // "CHENNAI(MAA),INDIA"
        // AIR: a 3-letter search like "MAA" / "DXB" also finds the airport by its code
        const iataLike = mode === "air" && /^[A-Z]{3}$/.test(Q) ? [{ locode: { [Op.like]: `__${Q}` } }] : [];
        where[Op.or] = code ? [{ locode: code }] : air3 ? [{ locode: { [Op.like]: `__${air3}` } }] : [
            ...iataLike,
            { name: { [Op.like]: `${Q}%` } },
            { name: { [Op.like]: `% ${Q}%` } },
            { name: { [Op.like]: `%(${Q}%` } },
            { locode: { [Op.like]: `${Q}%` } },
            { countryName: { [Op.like]: `${Q}%` } },
        ];
    }
    let rows = await PortModel.findAll({ where, order: [["usageCount", "DESC"], ["name", "ASC"]], limit: Q ? 300 : limit * 4 });

    // AIR → airports; SEA → anything that is not only an airport
    if (mode === "air") rows = rows.filter((p) => !p.functions || p.functions.includes("airport"));
    if (mode === "sea") rows = rows.filter((p) => !p.functions || p.functions.split(",").some((f) => f !== "airport"));

    const rank = (p) => {
        const n = up(p.name);
        if (Q && (n === Q || up(p.locode) === Q || (mode === "air" && iataOf(p) === Q))) return 0;
        if (Q && n.startsWith(Q)) return 1;
        if (Q && up(p.locode).startsWith(Q)) return 2;
        if (Q && n.split(/[\s(),.-]+/).some((w) => w.startsWith(Q))) return 3;
        return 4;
    };
    return rows.sort((a, b) => rank(a) - rank(b) || (b.usageCount || 0) - (a.usageCount || 0) || `${a.name}`.localeCompare(`${b.name}`))
               .slice(0, limit);
};

// ─────────────────────────────────────────────────────────────────────────────

const searchPorts = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const q = s(req.body?.q).replace(/\s+/g, " ").slice(0, 60);
        const mode = ["sea", "air"].includes(req.body?.mode) ? req.body.mode : "";
        const limit = Math.min(50, Math.max(5, parseInt(req.body?.limit, 10) || 20));

        let rows = await searchLocal(q, mode, limit);
        let fromApi = false, apiError = null;
        // only a real search text (3+ letters, not a full label) goes to the API
        const plain = q.replace(/\(.*$/, "").trim();
        const exact = rows.some((r) => up(r.locode) === up(plain) || up(r.name) === up(plain) || (mode === "air" && iataOf(r) === up(plain)));
        if (rows.length < 5 && !exact && plain.length >= 3 && !alreadyAsked(mode, plain)) {
            const r = await fetchFromApi(plain, mode);
            fromApi = true; apiError = r.error;
            if (r.saved || !r.error) rows = await searchLocal(q, mode, limit);
        }
        return res.json({ status: 1, message: "Ports fetched", data: rows.map((r) => toClient(r, mode)), fromApi, apiError });
    } catch (err) {
        console.error("searchPorts:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const markUsed = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const id = parseInt(req.body?.id, 10);
        if (id) await PortModel.increment("usageCount", { where: { id } });
        return res.json({ status: 1, message: "OK" });
    } catch (err) {
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ── Masters → Ports ──
const readBody = (b) => {
    const data = {};
    if (b.name !== undefined) data.name = up(b.name);
    if (b.locode !== undefined) data.locode = up(b.locode) || null;
    if (b.country !== undefined) data.country = up(b.country).slice(0, 2) || null;
    if (b.countryName !== undefined) data.countryName = up(b.countryName) || null;
    if (b.subdivision !== undefined) data.subdivision = up(b.subdivision) || null;
    if (b.functions !== undefined) data.functions = s(b.functions).toLowerCase().replace(/\s+/g, "") || null;
    if (b.status !== undefined && [0, 1].includes(Number(b.status))) data.status = Number(b.status);
    if (data.locode && !/^[A-Z]{2}[A-Z0-9]{3}$/.test(data.locode)) return { error: "UN/LOCODE must be 5 characters, e.g. INMAA" };
    if (data.locode && !data.country) data.country = data.locode.slice(0, 2);
    if (data.country && !data.countryName) data.countryName = countryNameOf(data.country);
    return { data };
};

const listPorts = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const { search, includeInactive } = req.body || {};
        const where = { status: includeInactive ? { [Op.ne]: 2 } : 1 };
        if (s(search)) {
            const q = `%${s(search)}%`;
            where[Op.or] = [{ name: { [Op.like]: q } }, { locode: { [Op.like]: q } }, { countryName: { [Op.like]: q } }];
        }
        const rows = await PortModel.findAll({ where, order: [["countryName", "ASC"], ["name", "ASC"]], limit: 5000 });
        const key = !!process.env.FREIGHTUTILS_API_KEY;
        return res.json({ status: 1, message: "Ports fetched", data: rows.map(toClient), apiKeySet: key,
                          apiCallsToday: callDay === today() ? callCount : 0, apiDailyLimit: DAY_LIMIT() });
    } catch (err) {
        console.error("listPorts:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createPort = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "port-master")) return res.status(403).json({ status: 0, message: "Access denied" });
        const { data, error } = readBody(req.body || {});
        if (error) return res.status(400).json({ status: 0, message: error });
        if (!data.name) return res.status(400).json({ status: 0, message: "Port name is required" });
        if (data.locode) {
            const dup = await PortModel.findOne({ where: { locode: data.locode } });
            if (dup && Number(dup.status) !== 2) return res.status(409).json({ status: 0, message: `${data.locode} already exists (${dup.name})` });
            if (dup) { await dup.update({ ...data, source: "MANUAL", status: 1 }); return res.json({ status: 1, message: `${dup.name} added`, data: toClient(dup) }); }
        }
        const row = await PortModel.create({ ...data, source: "MANUAL", status: data.status ?? 1 });
        return res.json({ status: 1, message: `${row.name} added`, data: toClient(row) });
    } catch (err) {
        console.error("createPort:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const updatePort = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "port-master")) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await PortModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Port not found" });
        const { data, error } = readBody(req.body || {});
        if (error) return res.status(400).json({ status: 0, message: error });
        if (data.name === "") return res.status(400).json({ status: 0, message: "Port name is required" });
        if (data.locode && data.locode !== row.locode) {
            const dup = await PortModel.findOne({ where: { locode: data.locode, id: { [Op.ne]: row.id } } });
            if (dup) return res.status(409).json({ status: 0, message: `${data.locode} already exists (${dup.name})` });
        }
        await row.update({ ...data, source: "MANUAL" });       // edited by hand → API refreshes leave it alone
        return res.json({ status: 1, message: `${row.name} updated`, data: toClient(row) });
    } catch (err) {
        console.error("updatePort:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const deletePort = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "port-master")) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await PortModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Port not found" });
        await row.update({ status: 2, source: "MANUAL" });     // MANUAL: the API won't bring it back
        return res.json({ status: 1, message: `${row.name} deleted` });
    } catch (err) {
        console.error("deletePort:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { searchPorts, markUsed, listPorts, createPort, updatePort, deletePort };
