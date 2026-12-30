// expBl.controller.js — Export Bill of Lading
//
//  • createFromBooking: one BL per booking — copies parties (with addresses from the
//    Company Master), ports, vessel, packages, containers, description and marks.
//    If the booking already has a BL, that BL is returned instead.
//  • list / get / update (draft only) / confirm / revert to draft / refresh from booking /
//    delete (draft only) / history
//  • Confirm writes the BL no back to the booking (HBL no for a HOUSE BL, MBL no for MASTER).

"use strict";

const Sequelize = require("sequelize");
const MODELS    = require("../models");
const appUtil   = require("../appUtil");
const { logActivity, getRecordHistory } = require("./activityLog.controller");

const Op           = Sequelize.Op;
const BlModel      = MODELS.expBl;
const BookingModel = MODELS.expBooking;
const CompanyModel = MODELS.company;
const BranchModel  = MODELS.companyBranch;
const ActivityLogModel = MODELS.activityLog;
const EmployeeModel    = MODELS.employee;

const OWN = { name: "LOGISTICS SHIPPING SERVICE PRIVATE LIMITED", city: "CHENNAI" };
const STATUSES = ["DRAFT_BL", "CONFIRMED_BL"];
const BL_TYPES = ["HOUSE", "MASTER", "SEAWAY", "EXPRESS"];
const PARTY_KEYS = ["shipper", "consignee", "forwarder", "overseasAgent", "notify1", "notify2"];

/** real columns that the screen can edit */
const COLUMNS = [
    "blNo", "blType", "blRef", "blIssuer", "placeOfReceipt", "portOfLoading", "portOfDischarge", "placeOfDelivery",
    "finalDestination", "vessel", "voyageNo", "noOfPackages", "packageType", "grossWt", "netWt", "volumeCbm",
    "containerNos", "noOfContainer", "dateOfIssue", "placeOfIssue", "description", "containerInfo", "marksAndNos", "shipmentTerm",
];
/** everything else on the BL screen, kept in `details` */
const DETAIL_KEYS = [
    "blIssuerInternal", "consigneeToOrder", "notifySameAsConsignee", "countryOfOrigin", "freight", "freightText",
    "freightPayable", "chargesTotal", "chargesCurrency", "noOfOriginals", "copies", "blFormat", "originalSeal",
    "additionalSeal", "otherSeal", "invoiceNo", "invoiceDate", "sbNo", "sbDate", "releaseType", "iecCode", "poNo",
    "shippedOnBoard", "shippedOnBoardDate", "totalShipmentDesc", "annexure", "freeze", "containerFormat",
];
const LIST_ATTRIBUTES = [
    "id", "blNo", "blType", "blStatus", "blRef", "bookingId", "bookingNo", "bookingRef", "bookingDate", "shipmentType",
    "shipper", "consignee", "portOfLoading", "portOfDischarge", "finalDestination", "vessel", "voyageNo",
    "noOfPackages", "packageType", "grossWt", "containerNos", "noOfContainer", "dateOfIssue", "createdAt", "updatedAt",
];
const TEXT_LIMIT = 4000;   // Description / Marks & Nos character limit

/** BL Format decides what gets printed:
 *   DRAFT          → one draft page (no originals / copies, unsigned)
 *   ORIGINAL       → "No of Originals" ORIGINAL pages + "Copies" NON NEGOTIABLE pages
 *   EXPRESS        → express release: 0 originals, 1 page
 *   MBL_ORG        → master BL, same rules as ORIGINAL
 *   MBL_EXP        → master BL, same rules as EXPRESS
 *   AMS_CHECKLIST  → one AMS checklist page (unsigned)
 *   ACI_FILLING    → one ACI filing page (unsigned) */
const BL_FORMATS = ["EXPRESS", "DRAFT", "ORIGINAL", "MBL_EXP", "MBL_ORG", "AMS_CHECKLIST", "ACI_FILLING"];
const EXPRESS_FORMATS = ["EXPRESS", "MBL_EXP"];
const ORIGINAL_FORMATS = ["ORIGINAL", "MBL_ORG"];
const normFormat = (v) => {
    const x = `${v ?? ""}`.toUpperCase().trim().replace(/[\s-]+/g, "_");
    if (BL_FORMATS.includes(x)) return x;
    if (x.startsWith("MBL") && /EXP/.test(x)) return "MBL_EXP";
    if (x.startsWith("MBL")) return "MBL_ORG";
    if (x.includes("AMS")) return "AMS_CHECKLIST";
    if (x.includes("ACI")) return "ACI_FILLING";
    if (/EXPRESS|SEAWAY|TELEX/.test(x)) return "EXPRESS";
    if (x.includes("DRAFT")) return "DRAFT";
    return "ORIGINAL";
};
/** EXPRESS / MBL EXP always mean 0 originals + 1 copy */
const applyFormat = (det) => {
    det.blFormat = normFormat(det.blFormat);
    if (EXPRESS_FORMATS.includes(det.blFormat)) { det.noOfOriginals = "0"; det.copies = "1"; det.releaseType = "EXPRESS RELEASE"; }
    return det;
};

// ─── helpers ──────────────────────────────────────────────────────────────────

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
const ACCESS = ["exp-bill-of-lading", "exp-bl", "exp-booking"];

const parseAny = (raw, fb) => {
    if (raw === null || raw === undefined || raw === "") return fb;
    if (typeof raw === "string") { try { return JSON.parse(raw); } catch { return fb; } }
    try { return JSON.parse(JSON.stringify(raw)); } catch { return fb; }   // fresh copy — never edit a live JSON value
};
const arr = (v) => { const x = parseAny(v, []); return Array.isArray(x) ? x : []; };
const obj = (v) => { const x = parseAny(v, {}); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; };
const s   = (v) => (v === null || v === undefined) ? "" : `${v}`.trim();
const up  = (v) => s(v).toUpperCase();
const today = () => new Date().toISOString().slice(0, 10);
const dateOrNull = (v) => { const x = s(v); return /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null; };
const label = (k) => k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const empName = (e) => e ? (`${e.firstname || ""} ${e.lastname || ""}`.trim() || e.email || "") : "";
const fyOf = (d) => {
    const dt = d ? new Date(d) : new Date();
    const y = dt.getMonth() >= 3 ? dt.getFullYear() : dt.getFullYear() - 1;
    return `${String(y).slice(2)}${String(y + 1).slice(2)}`;
};

/** "2*40 HC, 1*20 GP" from the container list */
const containerSummary = (list) => {
    const c = {};
    list.forEach((x) => { const t = up(x.contType) || "CONTAINER"; c[t] = (c[t] || 0) + 1; });
    return Object.entries(c).map(([t, n]) => `${n}*${t}`).join(", ");
};

/** the CONTAINER INFO text printed on the BL (same rules as the screen's "Refresh" button) */
const buildContainerInfo = (list, compact) => {
    const rows = list.filter((c) => s(c.contNo));
    if (!rows.length) return "";
    if (compact) {
        return ["CONTAINER NO / TYPE / LINER SEAL / CUSTOM SEAL / PKGS / GROSS WT"]
            .concat(rows.map((c) => [`${up(c.contNo)} / ${up(c.contType)}`, up(c.linerSealNo) || "-", up(c.customSealNo) || "-",
                `${s(c.docNoOfPkgs) || "-"} PKGS`, `${s(c.docGrossWt) || "-"} KGS`].join(" / "))).join("\n");
    }
    return rows.map((c) => [
        "CONTAINER NO.", `${up(c.contNo)}${c.contType ? ` / ${up(c.contType)}` : ""}`,
        "LINER SEAL NO.", up(c.linerSealNo),
        "CUSTOM SEAL NO.", up(c.customSealNo),
        ...(s(c.docNoOfPkgs) || s(c.docGrossWt) ? [`${s(c.docNoOfPkgs) || "-"} PKGS / ${s(c.docGrossWt) || "-"} KGS`] : []),
    ].join("\n")).join("\n\n");
};

/** company + branch from the Company Master by name (for addresses) */
const findCompany = async (name, t) => {
    const n = up(name);
    if (!n || /^SAME AS/.test(n)) return null;
    return CompanyModel.findOne({
        where: { status: 1, companyName: n },
        include: [{ model: BranchModel, as: "branches", required: false }],
        transaction: t,
    });
};
const partyFrom = async (name, branchCity, t) => {
    const n = up(name);
    if (!n || /^SAME AS/.test(n)) return { companyId: null, name: "", printName: "", branch: "", address: "" };
    const c = await findCompany(n, t);
    const branches = c ? (c.branches || []).filter((b) => Number(b.status ?? 1) !== 2) : [];
    const br = branches.find((b) => up(b.city) === up(branchCity)) || branches.find((b) => b.isDefault) || branches[0] || null;
    return {
        companyId: c?.id || null, name: n, printName: n,
        branch: up(br?.city || branchCity), address: s(br?.address),
    };
};

/** booking → BL fields (used by create and by "refresh from booking") */
const buildFromBooking = async (bk, t) => {
    const d = obj(bk.details);
    const conts = arr(bk.containers).map((c) => ({
        contNo: up(c.contNo), contType: up(c.contType), linerSealNo: up(c.linerSealNo), customSealNo: up(c.customSealNo),
        otSealNo: up(c.otSealNo),
        docNoOfPkgs: s(c.docNoOfPkgs) || s(c.noOfPkg), docGrossWt: s(c.docGrossWt) || s(c.grossWt),
        docNetWt: s(c.docNetWt) || s(c.netWt), docVolume: s(c.docVolume) || s(c.volumeCbm),
    }));
    const inv = arr(bk.invoices)[0] || {}, sb = arr(bk.shippingBills)[0] || {};
    const notifyName = up(bk.notifyParty || d.notifyParty);
    const sameAsConsignee = /^SAME AS CONSIGNEE/.test(notifyName);
    const pay = up(d.freightPaymentMode);
    const freight = pay.startsWith("COLL") ? "C" : "P";
    const blType = BL_TYPES.includes(up(d.blType)) ? up(d.blType) : "HOUSE";

    const parties = {
        shipper:       await partyFrom(bk.shipper, bk.shipperBranch || d.shipperBranch, t),
        consignee:     await partyFrom(bk.consignee, bk.consigneeBranch || d.consigneeBranch, t),
        forwarder:     await partyFrom(bk.forwarder || d.forwarder, d.forwarderBranch || OWN.city, t),
        overseasAgent: await partyFrom(bk.overseasAgent || d.overseasAgent, d.overseasAgentBranch, t),
        notify1:       sameAsConsignee ? { companyId: null, name: "", printName: "", branch: "", address: "" }
                                       : await partyFrom(notifyName, d.notifyPartyBranch, t),
        notify2:       { companyId: null, name: "", printName: "", branch: "", address: "" },
    };
    if (sameAsConsignee) parties.notify1 = { ...parties.consignee };

    return {
        cols: {
            blType,
            blNo: up(blType === "MASTER" ? (d.mblNo || bk.mblMawbNo) : (d.hblNo || bk.hblHawbNo)) || null,
            blIssuer: up(bk.forwarder || d.forwarder) || OWN.name,
            bookingId: bk.id, bookingNo: bk.bookingNo, bookingRef: bk.bookingRef || null,
            bookingDate: dateOrNull(bk.bookingDate), shipmentType: bk.shipmentType || null,
            placeOfReceipt: up(bk.placeOfReceipt) || null, portOfLoading: up(bk.originPort) || null,
            portOfDischarge: up(bk.destinationPort) || null, placeOfDelivery: up(bk.placeOfDelivery) || null,
            finalDestination: up(bk.placeOfDelivery || bk.destinationPort) || null,
            shipper: parties.shipper.name || null, consignee: parties.consignee.name || null,
            notifyParty: (sameAsConsignee ? "SAME AS CONSIGNEE" : parties.notify1.name) || null,
            vessel: up(bk.vesselName) || null, voyageNo: up(bk.voyageNo) || null,
            noOfPackages: s(bk.noOfPackages) || null, packageType: up(bk.packageType) || null,
            grossWt: s(bk.grossWt) || null, netWt: s(bk.netWt) || null, volumeCbm: s(bk.volumeCbm) || null,
            containerNos: conts.map((c) => c.contNo).filter(Boolean).join(", ") || null,
            noOfContainer: containerSummary(conts) || s(bk.noOfContainer) || null,
            placeOfIssue: OWN.city,
            dateOfIssue: dateOrNull(d.hblDate) || null,
            description: s(d.goodsDescription || bk.commodity).slice(0, TEXT_LIMIT) || null,
            containerInfo: buildContainerInfo(conts, false) || null,
            marksAndNos: s(d.marksAndNos).slice(0, TEXT_LIMIT) || null,
            shipmentTerm: up(d.consolMode) || null,
        },
        parties, containers: conts,
        details: {
            blIssuerInternal: !!d.forwarderInternal, consigneeToOrder: "", notifySameAsConsignee: sameAsConsignee,
            countryOfOrigin: "INDIA", freight, freightText: freight === "C" ? "FREIGHT COLLECT" : "FREIGHT PREPAID",
            freightPayable: freight === "C" ? "DESTINATION" : "ORIGIN", chargesTotal: "", chargesCurrency: "INR",
            noOfOriginals: "3", copies: "0", blFormat: "ORIGINAL", originalSeal: "", additionalSeal: "", otherSeal: "",
            invoiceNo: up(inv.invNo || bk.invoiceNo), invoiceDate: dateOrNull(inv.invDate) || "",
            sbNo: up(sb.sbNo || bk.sbNo), sbDate: dateOrNull(sb.sbDate) || "",
            releaseType: "", iecCode: up(d.iecCode), poNo: up(bk.shipperPo || d.shipperPo),
            shippedOnBoard: false, shippedOnBoardDate: "", totalShipmentDesc: "", annexure: "",
            freeze: false, containerFormat: false,
        },
    };
};

/** DB row → screen object: columns + details flattened, JSON blocks as arrays/objects */
const toClient = (row) => {
    const j = row.toJSON();
    const d = obj(j.details);
    const parties = obj(j.parties);
    PARTY_KEYS.forEach((k) => { parties[k] = { companyId: null, name: "", printName: "", branch: "", address: "", ...obj(parties[k]) }; });
    delete j.details;
    applyFormat(d);
    return { ...d, ...j, parties, containers: arr(j.containers), otherCharges: arr(j.otherCharges) };
};

const flat = (v) => (v === null || v === undefined) ? "" : (typeof v === "object" ? JSON.stringify(v) : `${v}`);

// ─── endpoints ────────────────────────────────────────────────────────────────

// POST expBl/createFromBooking  { bookingId }  → the booking's BL (made now, or the one it already has)
/**
 * BL no → booking: the HBL No for a house BL, the MBL No for a master BL.
 * Runs when the BL is created, when its BL No / type changes, and when it is confirmed.
 */
const syncBookingNo = async (row, t, oldNo, oldType) => {
    const opt = t ? { transaction: t } : {};
    const bk = row.bookingId ? await BookingModel.findByPk(row.bookingId, opt) : null;
    if (!bk) return;
    const d = obj(bk.details);
    // the BL switched house ↔ master: clear the old side if it still shows this BL's old number
    if (oldType && oldType !== row.blType && oldNo) {
        if (oldType === "MASTER" && d.mblNo === oldNo) { d.mblNo = ""; bk.mblMawbNo = null; }
        if (oldType !== "MASTER" && d.hblNo === oldNo) { d.hblNo = ""; bk.hblHawbNo = null; }
    }
    if (row.blType === "MASTER") { bk.mblMawbNo = row.blNo; d.mblNo = row.blNo; if (row.dateOfIssue) d.mblDate = d.mblDate || row.dateOfIssue; }
    else { bk.hblHawbNo = row.blNo; d.hblNo = row.blNo; if (row.dateOfIssue) d.hblDate = d.hblDate || row.dateOfIssue; }
    bk.details = d; bk.changed("details", true);
    await bk.save(opt);
};
// ─── BL → booking: ask first ─────────────────────────────────────────────────
// After a BL is saved / confirmed, the screen gets `bookingDiff` (BL values that differ from the booking)
// and asks which ones to copy to the booking. Nothing is copied without that answer (except the BL No on create).

/** [BL field, booking field, label] — plain BL columns */
const BOOKING_MAP = [
    ["shipper",         "shipper",          "Shipper"],
    ["consignee",       "consignee",        "Consignee"],
    ["notifyParty",     "notifyParty",      "Notify Party"],
    ["placeOfReceipt",  "placeOfReceipt",   "Place of Receipt"],
    ["portOfLoading",   "originPort",       "Port of Loading"],
    ["portOfDischarge", "destinationPort",  "Port of Discharge"],
    ["placeOfDelivery", "placeOfDelivery",  "Place of Delivery"],
    ["vessel",          "vesselName",       "Vessel"],
    ["voyageNo",        "voyageNo",         "Voyage No"],
    ["noOfPackages",    "noOfPackages",     "No of Packages"],
    ["packageType",     "packageType",      "Package Type"],
    ["grossWt",         "grossWt",          "Gross Wt"],
    ["netWt",           "netWt",            "Net Wt"],
    ["volumeCbm",       "volumeCbm",        "Volume (CBM)"],
    ["description",     "goodsDescription", "Goods Description"],
    ["marksAndNos",     "marksAndNos",      "Marks & Nos"],
];
/** values kept in the BL's parties block: [key, booking field, label, BL party, part] */
const PARTY_MAP = [
    ["shipperBranch",   "shipperBranch",    "Shipper Branch",   "shipper",       "branch"],
    ["consigneeBranch", "consigneeBranch",  "Consignee Branch", "consignee",     "branch"],
    ["overseasAgent",   "overseasAgent",    "Overseas Agent",   "overseasAgent", "name"],
];
/** booking "<party>Id" to keep in step when a party name is copied */
const PARTY_ID_OF = { shipper: "shipper", consignee: "consignee", notifyParty: "notify1", overseasAgent: "overseasAgent" };
/** BL value for a diff key (columns or parties block) */
const blValueOf = (row, key) => {
    const pm = PARTY_MAP.find((m) => m[0] === key);
    if (pm) return s(obj(obj(row.parties)[pm[3]])[pm[4]]);
    return s(row[key]);
};
/** booking field → value (columns first, then details) */
const bookingVal = (bk, f) => {
    const col = bk.get ? bk.get(f) : bk[f];
    if (col !== undefined && col !== null && `${col}` !== "") return col;
    return obj(bk.details)[f];
};
const same = (a, b) => s(a).replace(/\s+/g, " ").toUpperCase() === s(b).replace(/\s+/g, " ").toUpperCase();

/** BL values that are filled and differ from the booking → [{ key, label, booking, bl }] */
const bookingDiffOf = (row, bk) => {
    if (!bk || Number(bk.status) === 2 || up(bk.bookingStatus) === "CANCELLED") return [];
    const out = [];
    [...BOOKING_MAP, ...PARTY_MAP].forEach(([key, bkf, lbl]) => {
        const v = blValueOf(row, key);
        if (v && !same(v, bookingVal(bk, bkf))) out.push({ key, label: lbl, booking: s(bookingVal(bk, bkf)), bl: v });
    });
    const master = row.blType === "MASTER";
    const d = obj(bk.details);
    const curNo = master ? (d.mblNo || bk.mblMawbNo) : (d.hblNo || bk.hblHawbNo);
    if (s(row.blNo) && !same(row.blNo, curNo)) out.push({ key: "blNo", label: master ? "MBL No" : "HBL No", booking: s(curNo), bl: s(row.blNo) });
    const curDate = master ? d.mblDate : d.hblDate;
    if (row.dateOfIssue && s(curDate).slice(0, 10) !== s(row.dateOfIssue).slice(0, 10))
        out.push({ key: "dateOfIssue", label: master ? "MBL Date" : "HBL Date", booking: s(curDate), bl: s(row.dateOfIssue) });
    return out;
};
const bookingDiffFor = async (row) => bookingDiffOf(row, row.bookingId ? await BookingModel.findByPk(row.bookingId) : null);

// POST expBl/applyToBooking  { id, keys: ["vessel", "blNo", ...] }  — copy the ticked BL values to its booking
const applyToBooking = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BlModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        const bk = row.bookingId ? await BookingModel.findByPk(row.bookingId) : null;
        if (!bk || Number(bk.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found" });
        const keys = Array.isArray(req.body?.keys) ? req.body.keys : [];
        const diff = bookingDiffOf(row, bk).filter((x) => keys.includes(x.key));
        if (!diff.length) return res.json({ status: 1, message: "Nothing to update", data: { updated: [] } });

        const d = obj(bk.details);
        const master = row.blType === "MASTER";
        diff.forEach((x) => {
            if (x.key === "blNo") {
                if (master) { bk.mblMawbNo = x.bl; d.mblNo = x.bl; } else { bk.hblHawbNo = x.bl; d.hblNo = x.bl; }
                return;
            }
            if (x.key === "dateOfIssue") { d[master ? "mblDate" : "hblDate"] = x.bl.slice(0, 10); return; }
            const bkf = [...BOOKING_MAP, ...PARTY_MAP].find((m) => m[0] === x.key)[1];
            if (BookingModel.rawAttributes[bkf]) bk.set(bkf, x.bl);
            if (!BookingModel.rawAttributes[bkf] || bkf in d) d[bkf] = x.bl;   // detail field (or a copy kept in details)
            // a copied party name → also link the booking to that company (or unlink when the BL party is not in Company Master)
            if (PARTY_ID_OF[bkf]) {
                const cid = obj(obj(row.parties)[PARTY_ID_OF[bkf]]).companyId || "";
                if (BookingModel.rawAttributes[`${bkf}Id`]) bk.set(`${bkf}Id`, cid || null); else d[`${bkf}Id`] = cid;
            }
        });
        bk.details = d; bk.changed("details", true);
        bk.updated_by_id = me.id;
        await bk.save();

        logActivity(req, me, {
            module: "EXP_BOOKING", action: "UPDATE", recordId: bk.id,
            description: `Updated from BL ${row.blNo}: ${diff.map((x) => x.label).join(", ")}`,
            meta: { changes: diff.map((x) => ({ field: x.label, oldValue: x.booking, newValue: x.bl })) },
        });
        return res.json({ status: 1, message: `Booking ${bk.bookingNo || ""} updated (${diff.length} field${diff.length > 1 ? "s" : ""})`, data: { updated: diff.map((x) => x.key) } });
    } catch (err) {
        console.error("expBl.applyToBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

/** a deleted BL: take its number off the booking (only if the booking still shows it) */
const clearBookingNo = async (row) => {
    const bk = row.bookingId ? await BookingModel.findByPk(row.bookingId) : null;
    if (!bk || !row.blNo) return;
    const d = obj(bk.details);
    let changed = false;
    if (d.hblNo === row.blNo || bk.hblHawbNo === row.blNo) { d.hblNo = ""; bk.hblHawbNo = null; changed = true; }
    if (d.mblNo === row.blNo || bk.mblMawbNo === row.blNo) { d.mblNo = ""; bk.mblMawbNo = null; changed = true; }
    if (!changed) return;
    bk.details = d; bk.changed("details", true);
    await bk.save();
};

const createFromBooking = async (req, res) => {
    let t = null;
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const id = Number(req.body?.bookingId) || 0;
        const bk = id ? await BookingModel.findByPk(id) : null;
        if (!bk || Number(bk.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found" });
        if (up(bk.bookingStatus) === "CANCELLED" || s(bk.cancelReason)) return res.status(400).json({ status: 0, message: "Booking is cancelled" });
        if (up(bk.shipmentType).includes("AIR")) return res.status(400).json({ status: 0, message: "Bill of Lading is for sea shipments — use an Airway Bill for air" });
        // a BL only for a confirmed booking
        if (!["CONFIRMED", "CLOSED"].includes(up(bk.bookingStatus)) || !bk.bookingNo)
            return res.status(400).json({ status: 0, message: "Confirm the booking first — set its Status to CONFIRMED and save, then create the BL" });

        const existing = await BlModel.findOne({ where: { bookingId: bk.id, status: 1 }, order: [["id", "ASC"]] });
        if (existing) return res.json({ status: 1, existed: true, message: `Booking already has BL ${existing.blNo || "#" + existing.id}`, data: toClient(existing) });

        t = await MODELS.sequelize.transaction();
        const b = await buildFromBooking(bk, t);
        const row = await BlModel.create({
            ...b.cols, blStatus: "DRAFT_BL", parties: b.parties, containers: b.containers, otherCharges: [], details: b.details,
            status: 1, created_by_id: me.id, updated_by_id: me.id,
        }, { transaction: t });
        if (!row.blNo) await row.update({ blNo: `LSS/BL/${String(row.id).padStart(5, "0")}/${fyOf()}` }, { transaction: t });
        await syncBookingNo(row, t);   // the booking's HBL / MBL No = this BL's number straight away
        await t.commit(); t = null;

        logActivity(req, me, { module: "EXP_BL", action: "CREATE", recordId: row.id, description: `Created BL ${row.blNo} from booking ${bk.bookingNo}` });
        logActivity(req, me, { module: "EXP_BOOKING", action: "CREATE_BL", recordId: bk.id, description: `Created BL ${row.blNo}`, meta: { blId: row.id } });
        return res.json({ status: 1, existed: false, message: `BL ${row.blNo} created`, data: toClient(row) });
    } catch (err) {
        if (t) await t.rollback().catch(() => {});
        console.error("expBl.createFromBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/getBls  { blNo, bookingNo, bookingRef, shipper, consignee, containerNos, vessel, blStatus[], blType,
//                      shipmentType, issueFrom, issueTo, orderBy, sortingOrder, limit, offset }
const getBls = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const b = req.body || {};
        const where = { status: 1 };
        const like = (v) => ({ [Op.like]: `%${s(v)}%` });
        ["blNo", "bookingNo", "bookingRef", "shipper", "consignee", "containerNos", "vessel", "portOfLoading", "portOfDischarge"]
            .forEach((k) => { if (s(b[k])) where[k] = like(b[k]); });
        ["blType", "shipmentType"].forEach((k) => { if (b[k]) where[k] = b[k]; });
        const st = Array.isArray(b.blStatus) ? b.blStatus.filter(Boolean) : (b.blStatus ? [b.blStatus] : []);
        if (st.length) where.blStatus = { [Op.in]: st };
        if (b.bookingId) where.bookingId = Number(b.bookingId);
        if (b.issueFrom || b.issueTo) {
            where.dateOfIssue = {};
            if (b.issueFrom) where.dateOfIssue[Op.gte] = b.issueFrom;
            if (b.issueTo) where.dateOfIssue[Op.lte] = b.issueTo;
        }
        const orderBy = LIST_ATTRIBUTES.includes(b.orderBy) ? b.orderBy : "id";
        const dir = up(b.sortingOrder || "DESC") === "ASC" ? "ASC" : "DESC";
        const { count, rows } = await BlModel.findAndCountAll({
            where, attributes: LIST_ATTRIBUTES, order: [[orderBy, dir], ["id", "DESC"]],
            limit: Math.min(parseInt(b.limit, 10) || 10, 200), offset: parseInt(b.offset, 10) || 0,
        });
        return res.json({ status: 1, message: "BLs fetched", count, data: rows.map((r) => r.toJSON()) });
    } catch (err) {
        console.error("expBl.getBls:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/getBl  { id }
const getBl = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BlModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        return res.json({ status: 1, message: "BL fetched", data: toClient(row) });
    } catch (err) {
        console.error("expBl.getBl:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

/** screen values → { columns, details, parties, containers, otherCharges } (only what was sent) */
const clean = (b, current) => {
    const cols = {}, det = { ...obj(current.details) };
    COLUMNS.forEach((k) => {
        if (b[k] === undefined) return;
        if (k === "dateOfIssue") cols[k] = dateOrNull(b[k]);
        else if (["description", "containerInfo", "marksAndNos", "shipmentTerm", "containerNos"].includes(k)) cols[k] = s(b[k]) || null;
        else cols[k] = up(b[k]) || null;
    });
    if (cols.blType && !BL_TYPES.includes(cols.blType)) cols.blType = "HOUSE";
    DETAIL_KEYS.forEach((k) => {
        if (b[k] === undefined) return;
        if (["blIssuerInternal", "notifySameAsConsignee", "shippedOnBoard", "freeze", "containerFormat"].includes(k)) det[k] = !!b[k];
        else if (["invoiceDate", "sbDate", "shippedOnBoardDate"].includes(k)) det[k] = dateOrNull(b[k]) || "";
        else if (k === "annexure") det[k] = s(b[k]);
        else det[k] = up(b[k]);
    });
    applyFormat(det);
    const out = { cols, det };
    if (b.parties !== undefined) {
        const p = obj(b.parties);
        out.parties = {};
        PARTY_KEYS.forEach((k) => {
            const x = obj(p[k]);
            out.parties[k] = { companyId: Number(x.companyId) || null, name: up(x.name), printName: up(x.printName || x.name),
                               branch: up(x.branch), address: s(x.address).toUpperCase() };
        });
        if (det.notifySameAsConsignee) out.parties.notify1 = { ...out.parties.consignee };
        cols.shipper = out.parties.shipper.name || null;
        cols.consignee = out.parties.consignee.name || null;
        cols.notifyParty = (det.notifySameAsConsignee ? "SAME AS CONSIGNEE" : out.parties.notify1.name) || null;
    }
    if (b.containers !== undefined) {
        out.containers = arr(b.containers).map((c) => ({
            contNo: up(c.contNo), contType: up(c.contType), linerSealNo: up(c.linerSealNo), customSealNo: up(c.customSealNo),
            otSealNo: up(c.otSealNo), docNoOfPkgs: s(c.docNoOfPkgs), docGrossWt: s(c.docGrossWt), docNetWt: s(c.docNetWt), docVolume: s(c.docVolume),
        })).filter((c) => c.contNo || c.contType);
        cols.containerNos = out.containers.map((c) => c.contNo).filter(Boolean).join(", ") || null;
    }
    if (b.otherCharges !== undefined) {
        out.otherCharges = arr(b.otherCharges).map((c) => ({ chargeDesc: up(c.chargeDesc), amount: s(c.amount) })).filter((c) => c.chargeDesc || c.amount);
    }
    return out;
};

// POST expBl/update  { id, ...fields }   (draft only)
const updateBl = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const b = req.body || {};
        const row = b.id ? await BlModel.findByPk(b.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        if (row.blStatus !== "DRAFT_BL") return res.status(400).json({ status: 0, message: "A confirmed BL can't be edited — revert it to draft first" });

        const before = toClient(row);
        const c = clean(b, row);
        if (s(c.cols.description).length > TEXT_LIMIT) return res.status(400).json({ status: 0, message: `Description is over ${TEXT_LIMIT} characters — move the rest to the Annexure` });
        if (s(c.cols.marksAndNos).length > TEXT_LIMIT) return res.status(400).json({ status: 0, message: `Marks & Nos is over ${TEXT_LIMIT} characters` });
        if (c.cols.blNo) {
            const dup = await BlModel.findOne({ where: { status: 1, blNo: c.cols.blNo, id: { [Op.ne]: row.id } } });
            if (dup) return res.status(400).json({ status: 0, message: `BL No ${c.cols.blNo} is already used on booking ${dup.bookingNo}` });
        }
        const patch = { ...c.cols, details: c.det, updated_by_id: me.id };
        ["parties", "containers", "otherCharges"].forEach((k) => { if (c[k] !== undefined) patch[k] = c[k]; });
        row.set(patch);
        ["details", "parties", "containers", "otherCharges"].forEach((k) => { if (patch[k] !== undefined) row.changed(k, true); });
        await row.save();

        const after = toClient(row);
        const changes = [];
        const keys = [...COLUMNS, ...DETAIL_KEYS];
        keys.forEach((k) => { if (flat(before[k]) !== flat(after[k])) changes.push({ field: label(k), oldValue: flat(before[k]), newValue: flat(after[k]) }); });
        PARTY_KEYS.forEach((k) => ["printName", "branch", "address"].forEach((f) => {
            if (flat(before.parties[k][f]) !== flat(after.parties[k][f]))
                changes.push({ field: `${label(k)} ${label(f)}`, oldValue: flat(before.parties[k][f]), newValue: flat(after.parties[k][f]) });
        }));
        if (flat(before.containers) !== flat(after.containers)) changes.push({ field: "Containers", oldValue: `${before.containers.length} row(s)`, newValue: `${after.containers.length} row(s)` });
        if (flat(before.otherCharges) !== flat(after.otherCharges)) changes.push({ field: "Other Charges", oldValue: `${before.otherCharges.length} row(s)`, newValue: `${after.otherCharges.length} row(s)` });
        if (changes.length) logActivity(req, me, { module: "EXP_BL", action: "UPDATE", recordId: row.id, description: `Updated BL ${row.blNo}`, meta: { changes } });
        return res.json({ status: 1, message: "BL updated", data: after, bookingDiff: await bookingDiffFor(row) });
    } catch (err) {
        console.error("expBl.update:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/confirm  { id }  → CONFIRMED_BL, and the BL no goes back to the booking
const confirmBl = async (req, res) => {
    let t = null;
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BlModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        if (row.blStatus === "CONFIRMED_BL") return res.status(400).json({ status: 0, message: "BL is already confirmed" });
        const bl = toClient(row);
        const missing = [["blNo", "BL No"], ["portOfLoading", "Port of Loading"], ["portOfDischarge", "Port of Discharge"], ["description", "Description"]]
            .filter(([k]) => !s(bl[k])).map(([, l]) => l);
        if (!s(bl.parties.shipper.printName)) missing.push("Shipper");
        if (!s(bl.parties.consignee.printName)) missing.push("Consignee");
        if (ORIGINAL_FORMATS.includes(normFormat(bl.blFormat)) && !(parseInt(bl.noOfOriginals, 10) > 0)) missing.push("No of Originals (at least 1 for an ORIGINAL BL)");
        if (missing.length) return res.status(400).json({ status: 0, message: `Fill these before confirming: ${missing.join(", ")}` });

        t = await MODELS.sequelize.transaction();
        await row.update({ blStatus: "CONFIRMED_BL", confirmedAt: new Date(), confirmedBy: empName(me), dateOfIssue: row.dateOfIssue || today(), updated_by_id: me.id }, { transaction: t });
        // the BL No / date / other changes go to the booking only when the user says so (bookingDiff → popup)
        const bk = row.bookingId ? await BookingModel.findByPk(row.bookingId, { transaction: t }) : null;
        await t.commit(); t = null;
        logActivity(req, me, { module: "EXP_BL", action: "CONFIRM", recordId: row.id, description: `Confirmed BL ${row.blNo}` });
        if (bk) logActivity(req, me, { module: "EXP_BOOKING", action: "BL_CONFIRMED", recordId: bk.id, description: `BL ${row.blNo} confirmed` });
        return res.json({ status: 1, message: `BL ${row.blNo} confirmed`, data: toClient(row), bookingDiff: bookingDiffOf(row, bk) });
    } catch (err) {
        if (t) await t.rollback().catch(() => {});
        console.error("expBl.confirm:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/revertToDraft  { id, reason }
const revertToDraft = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BlModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        if (row.blStatus !== "CONFIRMED_BL") return res.status(400).json({ status: 0, message: "BL is already a draft" });
        const reason = s(req.body?.reason);
        if (!reason) return res.status(400).json({ status: 0, message: "Give a reason to revert the BL" });
        await row.update({ blStatus: "DRAFT_BL", confirmedAt: null, confirmedBy: null, updated_by_id: me.id });
        logActivity(req, me, { module: "EXP_BL", action: "REVERT", recordId: row.id, description: `BL ${row.blNo} back to draft: ${reason}` });
        return res.json({ status: 1, message: "BL is a draft again", data: toClient(row) });
    } catch (err) {
        console.error("expBl.revertToDraft:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/refreshFromBooking  { id }  → copy the booking again (keeps BL No, Ref, issue date, charges, annexure)
const refreshFromBooking = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BlModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        if (row.blStatus !== "DRAFT_BL") return res.status(400).json({ status: 0, message: "Revert the BL to draft first" });
        const bk = row.bookingId ? await BookingModel.findByPk(row.bookingId) : null;
        if (!bk || Number(bk.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found" });
        const b = await buildFromBooking(bk);
        const old = obj(row.details);
        const keep = { blNo: row.blNo, blRef: row.blRef, dateOfIssue: row.dateOfIssue || b.cols.dateOfIssue, blType: row.blType };
        row.set({
            ...b.cols, ...keep, parties: b.parties, containers: b.containers,
            details: { ...b.details, annexure: old.annexure || "", noOfOriginals: old.noOfOriginals || "3", copies: old.copies || "0",
                       blFormat: old.blFormat || "ORIGINAL", originalSeal: old.originalSeal || "", additionalSeal: old.additionalSeal || "",
                       otherSeal: old.otherSeal || "", releaseType: old.releaseType || "" },
            updated_by_id: me.id,
        });
        ["details", "parties", "containers"].forEach((k) => row.changed(k, true));
        await row.save();
        logActivity(req, me, { module: "EXP_BL", action: "REFRESH", recordId: row.id, description: `BL ${row.blNo} refreshed from booking ${bk.bookingNo}` });
        return res.json({ status: 1, message: "BL refreshed from the booking", data: toClient(row) });
    } catch (err) {
        console.error("expBl.refreshFromBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/delete  { id }  (draft only — soft delete)
const deleteBl = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, ...ACCESS)) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BlModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "BL not found" });
        if (row.blStatus !== "DRAFT_BL") return res.status(400).json({ status: 0, message: "Only a draft BL can be deleted" });
        await row.update({ status: 2, updated_by_id: me.id });
        await clearBookingNo(row);
        logActivity(req, me, { module: "EXP_BL", action: "DELETE", recordId: row.id, description: `Deleted draft BL ${row.blNo}` });
        return res.json({ status: 1, message: "BL deleted" });
    } catch (err) {
        console.error("expBl.delete:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBl/getHistory  { id }
const getHistory = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const rows = await getRecordHistory("EXP_BL", req.body?.id);
        return res.json({ status: 1, message: "History fetched", data: rows });
    } catch (err) {
        console.error("expBl.getHistory:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = {
    createFromBooking, getBls, getBl, updateBl, confirmBl, revertToDraft, refreshFromBooking, deleteBl, getHistory,
    _buildContainerInfo: buildContainerInfo, STATUSES, BL_TYPES, BL_FORMATS, applyToBooking,
};
