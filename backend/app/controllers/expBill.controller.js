"use strict";

// Export Billing — also bills Import bookings (Import → Billing CHA)
//  • a bill knows its booking table by bookingModule: "EXP" = exp_bookings, "IMP" = imp_bookings
//    (one table and one bill-number series for both, so invoice numbers never repeat)
//  • createFromBooking: Rate tab → bills
//      SELLING lines  → one Tax Invoice per FFR/CHA × Payable By (S = Shipper, B = Buyer/Consignee)
//      PURCHASE bills → one purchase bill per purchase entry in Rate → Purchase
//      (old flat PURCHASE rate lines → one purchase bill per FFR/CHA)
//    Lines already on a live bill are skipped, so Create Bill can be clicked again for new lines.
//  • list / get / update (draft only) / finalize (gives the bill number) / print / cancel / delete
//  • getBookingRates: the booking's rate lines not on any bill yet (Bill Details → Booking Rates).
//    Moving lines between Booking Rates and Bill Items is saved by update — lines left out stay
//    free for the next bill.

const Sequelize = require("sequelize");
const MODELS    = require("../models");
const appUtil   = require("../appUtil");
const { logActivity, getRecordHistory } = require("./activityLog.controller");

const Op           = Sequelize.Op;
const BillModel    = MODELS.expBill;
const BookingModel = MODELS.expBooking;
const ImpBookingModel = MODELS.impBooking;
/** "IMP" → import bookings, anything else → export bookings */
const modOf = (m) => (`${m || ""}`.toUpperCase() === "IMP" ? "IMP" : "EXP");
const bookingModelOf = (m) => (modOf(m) === "IMP" ? ImpBookingModel : BookingModel);
const bookingLogOf = (m) => (modOf(m) === "IMP" ? "IMP_BOOKING" : "EXP_BOOKING");
const CompanyModel = MODELS.company;
const BranchModel  = MODELS.companyBranch;
const ActivityLogModel = MODELS.activityLog;
const EmployeeModel    = MODELS.employee;

// ─── Our own company (Bill From on sales bills, Bill To on purchase bills) ──
// Edit these to match your letterhead / GST registration.
const OWN = {
    name:    "LOGISTICS SHIPPING SERVICE PRIVATE LIMITED",
    address: "NO 12, HARBOUR VIEW ROAD, AMBATTUR INDUSTRIAL ESTATE, CHENNAI 600058, TAMIL NADU",
    state:   "TAMIL NADU",
    gstin:   process.env.OWN_GSTIN || "33AAACL1234A1Z5",
};
const PREFIX = { SELLING: "NSTI", PURCHASE: "NSPB" };
const STATUSES = ["DRAFT_BILL", "FINAL_BILL", "PRINTED_BILL", "CANCELLED"];
const ROUNDING = ["NONE", "HALF EVEN", "ROUND OFF", "ROUND UP", "ROUND DOWN"];

const LIST_ATTRIBUTES = [
    "id", "billKind", "party", "billType", "billStatus", "billNo", "billDate", "financialYear",
    "bookingModule", "bookingId", "bookingNo", "bookingRef", "bookingDate", "shipmentType",
    "billFromName", "billToName", "billToBranch", "vendorInvoiceNo",
    "netAmount", "gstAmount", "totalAmount", "createdAt", "updatedAt",
];

// fields a user may change on a draft bill
const EDITABLE = [
    "billType", "billDate", "prefix", "billFromName", "billFromAddress", "billFromGstin",
    "billToCompanyId", "billToName", "billToBranch", "billToAddress", "billToGstin", "billToState",
    "deliveryToName", "deliveryToBranch", "deliveryToAddress", "vendorInvoiceNo", "vendorInvoiceDate",
    "mblNo", "hblNo", "sbNo", "beNo", "invoiceNo", "containerNos", "noOfContainer", "noOfPackages", "vessel", "voyageNo",
    "placeOfSupply", "description", "roundingMode", "taxExemption", "rcm", "isSez", "estimateTdsPer",
    "creditPeriod", "remarks", "party",
];
const DATES = ["billDate", "vendorInvoiceDate"];
const BOOLS = ["taxExemption", "rcm", "isSez"];


// ─── Helpers ──────────────────────────────────────────────────────────────────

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

// always a deep copy: Sequelize returns JSON columns as live objects, and editing those
// in place makes it think nothing changed (the update is then silently skipped)
const parseAny = (raw, fb) => {
    if (raw === null || raw === undefined || raw === "") return fb;
    if (typeof raw === "string") { try { return JSON.parse(raw); } catch { return fb; } }
    try { return JSON.parse(JSON.stringify(raw)); } catch { return fb; }
};
const arr = (v) => { const x = parseAny(v, []); return Array.isArray(x) ? x : []; };
const obj = (v) => { const x = parseAny(v, {}); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; };
const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const r2  = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const up  = (v) => (v === null || v === undefined || `${v}`.trim() === "") ? null : `${v}`.trim().toUpperCase();
const today = () => new Date().toISOString().slice(0, 10);

/** Indian financial year of a date: 2026-10-24 → "2627", 2027-02-01 → "2627" */
const fyOf = (d) => {
    const dt = d ? new Date(d) : new Date();
    const y = dt.getMonth() >= 3 ? dt.getFullYear() : dt.getFullYear() - 1;
    return `${String(y).slice(2)}${String(y + 1).slice(2)}`;
};

const label = (k) => k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

/** 776539 → "RUPEES SEVEN LAKH SEVENTY SIX THOUSAND FIVE HUNDRED AND THIRTY NINE ONLY" */
const amountInWords = (value) => {
    const n = Math.round(Math.abs(num(value)) * 100);
    const rupees = Math.floor(n / 100), paise = n % 100;
    if (!rupees && !paise) return "";
    const ones = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE",
        "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
    const tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
    const two = (x) => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`;
    const three = (x, last) => {
        const h = Math.floor(x / 100), r = x % 100;
        return [h ? `${ones[h]} HUNDRED` : "", r ? `${h && last ? "AND " : ""}${two(r)}` : ""].filter(Boolean).join(" ");
    };
    const words = (x) => {
        if (!x) return "";
        const crore = Math.floor(x / 10000000); x %= 10000000;
        const lakh = Math.floor(x / 100000); x %= 100000;
        const thou = Math.floor(x / 1000); x %= 1000;
        return [crore ? `${words(crore)} CRORE` : "", lakh ? `${two(lakh)} LAKH` : "",
            thou ? `${two(thou)} THOUSAND` : "", x ? three(x, true) : ""].filter(Boolean).join(" ");
    };
    let out = `RUPEES ${words(rupees) || "ZERO"}`;
    if (paise) out += ` AND ${two(paise)} PAISE`;
    return `${out} ONLY`;
};

const roundTotal = (v, mode) => {
    const x = num(v);
    switch (`${mode || "NONE"}`.toUpperCase()) {
        case "ROUND OFF":  return Math.round(x);
        case "ROUND UP":   return Math.ceil(x);
        case "ROUND DOWN": return Math.floor(x);
        case "HALF EVEN": {                          // banker's rounding to whole rupees
            const f = Math.floor(x), d = x - f;
            if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
            return Math.round(x);
        }
        default: return r2(x);
    }
};

/** one bill line: LC = local (INR); FC = foreign currency amounts (0 for INR lines) */
const calcItem = (it) => {
    const units = num(it.noOfUnits) || 1, rate = num(it.ratePerUnit), ex = num(it.exchangeRate) || 1, tax = num(it.taxPct);
    const fc = it.currency && `${it.currency}`.toUpperCase() !== "INR";
    const netFc = fc ? r2(rate * units) : 0;
    const netLc = r2(rate * units * (fc ? ex : 1));
    const taxLc = r2(netLc * tax / 100);
    const taxFc = fc ? r2(netFc * tax / 100) : 0;
    return {
        chargeType: it.chargeType || "", noOfUnits: units, ratePerUnit: rate, unit: it.unit || "",
        currency: (it.currency || "INR").toUpperCase(), exchangeRate: fc ? ex : 1, taxPct: tax,
        netLc, taxLc, grossLc: r2(netLc + taxLc), netFc, taxFc, grossFc: r2(netFc + taxFc),
        remarks: it.remarks || "", source: it.source || null,
        // contract the rate came from (Get Rates From Contract)
        ...(it.contractNo ? { contractNo: `${it.contractNo}`, contractId: it.contractId || null,
                              contractRate: num(it.contractRate), stdRate: num(it.stdRate) } : {}),
    };
};

/** first two digits of a GSTIN = state code ("33AAACL1234A1Z5" → "33"); "" when it isn't a GSTIN */
const gstStateCode = (g) => { const m = `${g || ""}`.trim().toUpperCase().match(/^(\d{2})[A-Z0-9]{13}$/); return m ? m[1] : ""; };
/** same state → CGST + SGST, different → IGST: by the two GSTINs, else Place of Supply vs our state */
const isIntraState = (b) => {
    const from = gstStateCode(b.billFromGstin), to = gstStateCode(b.billToGstin);
    if (from && to) return from === to;
    return !!b.placeOfSupply && `${b.placeOfSupply}`.trim().toUpperCase() === OWN.state;
};

/** totals, words, TDS, GST split and foreign-currency summary for a bill */
const calcBill = (b) => {
    const items = arr(b.items).map(calcItem);
    const net = r2(items.reduce((t, i) => t + i.netLc, 0));
    const gst = b.taxExemption ? 0 : r2(items.reduce((t, i) => t + i.taxLc, 0));
    const total = roundTotal(net + gst, b.roundingMode);
    const fx = {};
    items.filter((i) => i.currency !== "INR").forEach((i) => { fx[i.currency] = r2((fx[i.currency] || 0) + i.grossFc); });
    const fxList = Object.entries(fx).sort((a, z) => z[1] - a[1]);
    const intra = isIntraState(b);
    return {
        items, netAmount: net, gstAmount: gst, totalAmount: total,
        amountInWords: amountInWords(total),
        estimateTdsAmount: r2(net * num(b.estimateTdsPer) / 100),
        foreignCurr1: fxList[0]?.[0] || null, foreignAmount1: fxList[0]?.[1] ?? null,
        foreignCurr2: fxList[1]?.[0] || null, foreignAmount2: fxList[1]?.[1] ?? null,
        gstSplit: intra ? { cgst: r2(gst / 2), sgst: r2(gst - r2(gst / 2)), igst: 0 } : { cgst: 0, sgst: 0, igst: gst },
    };
};

const toClient = (row) => {
    const j = row.toJSON ? row.toJSON() : row;
    const out = { ...obj(j.details), ...j };
    delete out.details;
    out.items = arr(j.items);
    ["netAmount", "gstAmount", "totalAmount", "estimateTdsAmount", "estimateTdsPer", "foreignAmount1", "foreignAmount2"]
        .forEach((k) => { if (out[k] !== null && out[k] !== undefined) out[k] = num(out[k]); });
    BOOLS.forEach((k) => { out[k] = !!j[k]; });
    return out;
};

/** company-master branch (address, GSTIN, state) for a party name / id + city */
const lookupBranch = async (companyId, name, city) => {
    let company = companyId ? await CompanyModel.findByPk(companyId) : null;
    if (!company && name) company = await CompanyModel.findOne({ where: { companyName: `${name}`.trim().toUpperCase(), status: 1 } });
    if (!company || Number(company.status) === 2) return { company: null, branch: null };
    const branches = await BranchModel.findAll({ where: { companyId: company.id, status: 1 }, order: [["isDefault", "DESC"], ["city", "ASC"]] });
    const branch = branches.find((b) => b.city === up(city)) || branches[0] || null;
    return { company, branch };
};

const nextNumber = async (prefix, fy, t) => {
    const last = await BillModel.findOne({
        where: { prefix, financialYear: fy, billSeq: { [Op.ne]: null } },
        order: [["billSeq", "DESC"]], attributes: ["billSeq"], transaction: t, lock: t ? t.LOCK.UPDATE : undefined,
    });
    const seq = (last?.billSeq || 0) + 1;
    return { seq, billNo: `${prefix}${String(seq).padStart(5, "0")}/${fy}` };
};

/** write a bill's number / status back onto the booking lines it came from */
const syncBookingLines = async (bill, t) => {
    if (!bill.bookingId) return;
    const bk = await bookingModelOf(bill.bookingModule).findByPk(bill.bookingId, { transaction: t });
    if (!bk) return;
    const dead = Number(bill.status) === 2 || bill.billStatus === "CANCELLED";
    const touch = (line) => {
        if (`${line.billId}` !== `${bill.id}`) return line;
        if (dead) { const { billId, billNo, ...rest } = line; return { ...rest, billStatus: "DRAFT_BILL" }; }
        return { ...line, billNo: bill.billNo || null, billStatus: bill.billStatus };
    };
    const cs = obj(bk.chargeSets);
    ["FFR", "CHA"].forEach((p) => ["SELLING", "PURCHASE", "PROVISIONAL"].forEach((x) => {
        if (cs?.[p]?.[x]) cs[p][x] = arr(cs[p][x]).map(touch);
    }));
    const pbs = arr(bk.purchaseBills).map(touch);
    bk.set({ chargeSets: cs, purchaseBills: pbs, sellingCharges: cs?.FFR?.SELLING || [], purchaseCharges: cs?.FFR?.PURCHASE || [] });
    ["chargeSets", "purchaseBills", "sellingCharges", "purchaseCharges"].forEach((k) => bk.changed(k, true));
    await bk.save({ transaction: t });
};


// ─── Create bills from a booking ─────────────────────────────────────────────

// which booking party a selling line is billed to
const BILL_TO = {
    S: { field: "shipper",   branch: "shipperBranch",   id: "shipperId",   label: "Shipper" },
    B: { field: "consignee", branch: "consigneeBranch", id: "consigneeId", label: "Buyer (Consignee)" },
    C: { field: "consignee", branch: "consigneeBranch", id: "consigneeId", label: "Consignee" },
    A: { field: "overseasAgent", branch: null,          id: "overseasAgentId", label: "Overseas Agent" },
};

/** bill header fields copied from a booking (booking no, MBL/HBL, containers, vessel …) */
const commonFor = (booking) => {
    const bk = { ...obj(booking.details), ...booking.toJSON() };
    const containers = arr(booking.containers);
    return {
        bookingId: booking.id, bookingNo: booking.bookingNo, bookingRef: booking.bookingRef, bookingDate: booking.bookingDate,
        shipmentType: booking.shipmentType, mblNo: booking.mblMawbNo || bk.mblNo || null, hblNo: booking.hblHawbNo || bk.hblNo || null,
        sbNo: booking.sbNo, beNo: booking.beNo || null, invoiceNo: booking.invoiceNo,
        containerNos: containers.map((c) => [c.contNo, c.contType].filter(Boolean).join("-")).filter(Boolean).join(", ") || null,
        noOfContainer: containers.length
            ? Object.entries(containers.reduce((m, c) => { const k = c.contType || "CNTR"; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, v]) => `${v}*${k}`).join(", ")
            : (booking.noOfContainer || null),
        noOfPackages: booking.noOfPackages, vessel: booking.vesselName, voyageNo: booking.voyageNo,
        description: bk.goodsDescription || booking.commodity || null, billDate: today(),
    };
};

/** every company named on the booking, for the Bill To / Delivery To dropdowns */
const PARTY_ROLES = [
    ["shipper", "SHIPPER"], ["consignee", "CONSIGNEE"], ["notifyParty", "NOTIFY_PARTY"], ["overseasAgent", "OVERSEAS_AGENT"],
    ["forwarder", "FORWARDER"], ["customHouseAgent", "CHA"], ["liner", "LINER"], ["transporter", "TRANSPORTER"],
    ["coloader", "COLOADER"], ["containerFreightStation", "CFS"], ["bookingParty", "BOOKING_PARTY"],
];
const bookingParties = (bk) => {
    const d = obj(bk.details), out = [];
    PARTY_ROLES.forEach(([f, role]) => {
        const name = `${bk[f] || d[f] || ""}`.trim().toUpperCase();
        if (!name || /^SAME AS/.test(name) || name === OWN.name) return;
        const have = out.find((p) => p.name === name);
        if (have) { if (!have.roles.includes(role)) have.roles.push(role); return; }
        out.push({ name, role, roles: [role], companyId: d[`${f}Id`] || null });
    });
    return out;
};

/** Payable By on a selling line: only S (seller / shipper) or B (buyer / consignee); older A / C lines count as B */
const payOf = (l) => (`${l?.payableBy || "S"}`.trim().toUpperCase() === "S" ? "S" : "B");

/** a sales bill to a Domestic company is a Tax Invoice, to an Overseas company a Bill of Supply */
const billTypeFor = (company) => (up(company?.companyCategory) === "OVERSEAS" ? "Bill of Supply" : "Tax Invoice");

/** preview (dryRun) or create the bills for a booking */
const planBills = async (booking) => {
    const bk = { ...obj(booking.details), ...booking.toJSON() };
    const cs = obj(booking.chargeSets);
    const pbs = arr(booking.purchaseBills);

    // lines linked to a bill that is still alive are already billed
    const linked = new Set();
    [...["FFR", "CHA"].flatMap((p) => ["SELLING", "PURCHASE"].flatMap((x) => arr(cs?.[p]?.[x]))), ...pbs]
        .forEach((l) => { if (l.billId) linked.add(Number(l.billId)); });
    const alive = new Set(linked.size ? (await BillModel.findAll({
        where: { id: { [Op.in]: [...linked] }, status: 1, billStatus: { [Op.ne]: "CANCELLED" } }, attributes: ["id"],
    })).map((b) => b.id) : []);
    const isBilled = (l) => l.billId && alive.has(Number(l.billId));

    const common = commonFor(booking);

    const plans = [];

    // SELLING → per party × payable by
    for (const party of ["FFR", "CHA"]) {
        const lines = arr(cs?.[party]?.SELLING).map((l, idx) => ({ l, idx })).filter(({ l }) => !isBilled(l) && num(l.ratePerUnit) > 0);
        const groups = {};
        lines.forEach((x) => { const k = (x.l.payableBy || "S").toUpperCase(); (groups[k] = groups[k] || []).push(x); });
        for (const [payBy, list] of Object.entries(groups)) {
            const map = BILL_TO[payBy] || BILL_TO.S;
            const { company, branch } = await lookupBranch(bk[map.id], booking[map.field] || bk[map.field], map.branch ? (booking[map.branch] || bk[map.branch]) : null);
            const toName = company?.companyName || booking[map.field] || bk[map.field] || "";
            plans.push({
                kind: "SELLING", party, payableBy: payBy, billToLabel: map.label,
                sources: list.map((x) => ({ set: "SELLING", party, idx: x.idx })),
                bill: {
                    ...common, billKind: "SELLING", party, billType: billTypeFor(company), prefix: PREFIX.SELLING,
                    billFromName: OWN.name, billFromAddress: OWN.address, billFromGstin: OWN.gstin || null,
                    billToCompanyId: company?.id || null, billToName: toName, billToBranch: branch?.city || (map.branch ? booking[map.branch] : null) || null,
                    billToAddress: branch?.address || null, billToGstin: branch?.gstin || null, billToState: branch?.state || null,
                    deliveryToName: toName, deliveryToBranch: branch?.city || null, deliveryToAddress: branch?.address || null,
                    placeOfSupply: branch?.state || OWN.state,
                    items: list.map(({ l, idx }) => ({ ...l, source: { set: "SELLING", party, idx } })),
                },
            });
        }
    }

    // PURCHASE → one bill per purchase entry (Rate → Purchase)
    for (let i = 0; i < pbs.length; i++) {
        const pb = pbs[i];
        if (isBilled(pb) || !arr(pb.lines).length) continue;
        const party = pb.party === "CHA" ? "CHA" : "FFR";
        const { company, branch } = await lookupBranch(null, pb.payableTo, pb.branch);
        plans.push({
            kind: "PURCHASE", party, vendor: pb.payableTo || "", sources: [{ set: "PURCHASE_BILL", idx: i }],
            bill: {
                ...common, billKind: "PURCHASE", party, billType: pb.purchaseBillType || "Purchase Bill", prefix: PREFIX.PURCHASE,
                billFromName: pb.payableTo || "", billFromAddress: pb.address || branch?.address || null, billFromGstin: up(pb.taxRegNo) || branch?.gstin || null,
                billToCompanyId: company?.id || null,
                billToName: OWN.name, billToAddress: OWN.address, billToGstin: OWN.gstin || null, billToState: OWN.state,
                vendorInvoiceNo: pb.invNo || null, vendorInvoiceDate: pb.invoiceDate || null,
                placeOfSupply: branch?.state || OWN.state, rcm: !!pb.rcm, estimateTdsPer: num(pb.estimateTdsPer),
                creditPeriod: num(pb.creditPeriod), remarks: pb.remarks || null,
                roundingMode: ROUNDING.includes(`${pb.roundingMode}`.toUpperCase()) ? `${pb.roundingMode}`.toUpperCase() : "NONE",
                items: arr(pb.lines).map((l) => ({
                    chargeType: l.chargeType, noOfUnits: 1, ratePerUnit: l.rate, currency: l.currency,
                    exchangeRate: l.exRate, taxPct: l.taxPct, source: { set: "PURCHASE_BILL", idx: i },
                })),
            },
        });
    }

    // older flat PURCHASE rate lines (bookings saved before Rate → Purchase existed)
    for (const party of ["FFR", "CHA"]) {
        const lines = arr(cs?.[party]?.PURCHASE).map((l, idx) => ({ l, idx })).filter(({ l }) => !isBilled(l) && num(l.ratePerUnit) > 0);
        if (!lines.length) continue;
        const vendor = party === "FFR" ? (booking.liner || "") : (bk.chaInternal ? "" : booking.customHouseAgent || "");
        plans.push({
            kind: "PURCHASE", party, vendor, sources: lines.map((x) => ({ set: "PURCHASE", party, idx: x.idx })),
            bill: {
                ...common, billKind: "PURCHASE", party, billType: "Purchase Bill", prefix: PREFIX.PURCHASE,
                billFromName: vendor, billToName: OWN.name, billToAddress: OWN.address, billToGstin: OWN.gstin || null,
                billToState: OWN.state, placeOfSupply: OWN.state,
                items: lines.map(({ l, idx }) => ({ ...l, source: { set: "PURCHASE", party, idx } })),
            },
        });
    }

    plans.forEach((p) => { Object.assign(p.bill, calcBill(p.bill)); });
    return plans;
};

// POST expBill/createFromBooking  { bookingId, dryRun? }
const createFromBooking = async (req, res) => {
    let t = null;
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-booking", "exp-billing", "imp-booking", "imp-billing")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { bookingId, dryRun, kind } = req.body || {};
        const mod = modOf(req.body?.bookingModule);
        const booking = bookingId ? await bookingModelOf(mod).findByPk(bookingId) : null;
        if (!booking || Number(booking.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found — save the booking first" });
        if (booking.bookingStatus === "CANCELLED") return res.status(400).json({ status: 0, message: "Booking is cancelled" });
        if (!booking.bookingNo) return res.status(400).json({ status: 0, message: "Confirm the booking first — set its Status to CONFIRMED and save to get the booking no" });

        const plans = (await planBills(booking)).filter((p) => !kind || p.kind === kind);
        const summary = plans.map((p) => ({
            kind: p.kind, party: p.party, payableBy: p.payableBy || null, billTo: p.kind === "SELLING" ? p.bill.billToName : OWN.name,
            billToLabel: p.billToLabel || null, vendor: p.kind === "PURCHASE" ? p.bill.billFromName : null,
            lines: p.bill.items.length, netAmount: p.bill.netAmount, gstAmount: p.bill.gstAmount, totalAmount: p.bill.totalAmount,
            // the charges that go on this bill, for the preview
            charges: p.bill.items.map((i) => ({
                chargeType: i.chargeType || "(no charge type)", currency: i.currency,
                amountFc: i.currency !== "INR" ? i.grossFc : null, amountLc: i.grossLc, taxPct: i.taxPct,
            })),
            missingParty: p.kind === "SELLING" ? !p.bill.billToName : !p.bill.billFromName,
        }));
        if (dryRun) return res.json({ status: 1, message: plans.length ? "Bills to create" : "Nothing new to bill", data: summary });
        if (!plans.length) return res.status(400).json({ status: 0, message: "Nothing new to bill — every selling and purchase line is already on a bill" });

        t = await MODELS.sequelize.transaction();
        const created = [];
        for (const p of plans) {
            const { gstSplit, ...bill } = p.bill;
            const row = await BillModel.create({
                ...bill, bookingModule: mod, financialYear: fyOf(bill.billDate), billStatus: "DRAFT_BILL",
                details: { gstSplit, createdFrom: "BOOKING" }, created_by_id: me.id, status: 1,
            }, { transaction: t });
            created.push({ row, plan: p });
        }

        // mark the booking lines with their bill
        const cs = obj(booking.chargeSets), pbs = arr(booking.purchaseBills);
        created.forEach(({ row, plan }) => plan.sources.forEach((s) => {
            const mark = (l) => ({ ...l, billId: row.id, billNo: null, billStatus: "DRAFT_BILL" });
            if (s.set === "PURCHASE_BILL") pbs[s.idx] = mark(pbs[s.idx]);
            else cs[s.party][s.set][s.idx] = mark(cs[s.party][s.set][s.idx]);
        }));
        booking.set({ chargeSets: cs, purchaseBills: pbs, sellingCharges: cs?.FFR?.SELLING || [], purchaseCharges: cs?.FFR?.PURCHASE || [], updated_by_id: me.id });
        ["chargeSets", "purchaseBills", "sellingCharges", "purchaseCharges"].forEach((k) => booking.changed(k, true));
        await booking.save({ transaction: t });
        await t.commit(); t = null;

        created.forEach(({ row }) => logActivity(req, me, {
            module: "EXP_BILL", action: "CREATE", recordId: row.id,
            description: `Created ${row.billKind.toLowerCase()} bill (${row.party}) for ${row.bookingNo} — ${row.billKind === "SELLING" ? row.billToName : row.billFromName}`,
        }));
        logActivity(req, me, {
            module: bookingLogOf(mod), action: "CREATE_BILL", recordId: booking.id,
            description: `Created ${created.length} bill(s) from booking '${booking.bookingNo}'`,
            meta: { bills: created.map(({ row }) => row.id) },
        });

        return res.json({ status: 1, message: `${created.length} bill(s) created`, data: created.map(({ row }) => toClient(row)), summary });
    } catch (err) {
        if (t) await t.rollback().catch(() => {});
        console.error("createFromBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// POST expBill/newFromBooking  { bookingId }
//   Booking → Create Bill: opens Export Billing on a new draft sales bill for this booking.
//   Pick any company as Bill To, move the rates for it into Bill Items, save; repeat for the next company.
//   An empty draft left from an earlier click is reused instead of making another.
const newFromBooking = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-booking", "exp-billing", "imp-booking", "imp-billing")) return res.status(403).json({ status: 0, message: "Access denied" });

        const { bookingId } = req.body || {};
        const mod = modOf(req.body?.bookingModule);
        const booking = bookingId ? await bookingModelOf(mod).findByPk(bookingId) : null;
        if (!booking || Number(booking.status) === 2) return res.status(404).json({ status: 0, message: "Booking not found — save the booking first" });
        if (booking.bookingStatus === "CANCELLED") return res.status(400).json({ status: 0, message: "Booking is cancelled" });
        if (!booking.bookingNo) return res.status(400).json({ status: 0, message: "Confirm the booking first — set its Status to CONFIRMED and save to get the booking no" });

        // an empty draft from an earlier click → reuse it
        const drafts = await BillModel.findAll({ where: { bookingModule: mod, bookingId: booking.id, billKind: "SELLING", billStatus: "DRAFT_BILL", status: 1 }, order: [["id", "DESC"]] });
        const empty = drafts.find((x) => !arr(x.items).length);
        if (empty) {
            // older empty drafts were pre-set to Tax Invoice — clear it until Bill To is picked
            if (!empty.billToName && empty.billType === "Tax Invoice") await empty.update({ billType: null });
            return res.json({ status: 1, message: "Opening the empty draft bill of this booking", data: toClient(empty), reused: true });
        }

        // Bill Type stays empty: it is set when Bill To is picked (Domestic → Tax Invoice, Overseas → Bill of Supply)
        const bill = {
            ...commonFor(booking), billKind: "SELLING", party: "FFR", billType: null, prefix: PREFIX.SELLING,
            billFromName: OWN.name, billFromAddress: OWN.address, billFromGstin: OWN.gstin || null,
            // Bill To is picked on the bill: any company (the booking's own parties are listed first)
            billToCompanyId: null, billToName: null, billToBranch: null, billToAddress: null, billToGstin: null, billToState: null,
            deliveryToName: null, deliveryToBranch: null, deliveryToAddress: null,
            placeOfSupply: OWN.state, items: [],
        };
        const { gstSplit, ...calc } = calcBill(bill);
        const row = await BillModel.create({
            ...bill, ...calc, items: [], bookingModule: mod, financialYear: fyOf(bill.billDate), billStatus: "DRAFT_BILL",
            details: { gstSplit, createdFrom: "BOOKING" }, created_by_id: me.id, status: 1,
        });
        logActivity(req, me, { module: "EXP_BILL", action: "CREATE", recordId: row.id, description: `New draft bill for ${row.bookingNo}` });
        logActivity(req, me, { module: bookingLogOf(mod), action: "CREATE_BILL", recordId: booking.id, description: `Opened a new draft bill from booking '${booking.bookingNo}'`, meta: { bills: [row.id] } });
        return res.json({ status: 1, message: "Draft bill ready", data: toClient(row), reused: false });
    } catch (err) {
        console.error("newFromBooking:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Booking Rates (lines of the booking not on any bill yet) ─────────────────

const srcKey = (s) => s ? `${s.set}|${s.party || ""}|${s.idx}` : null;
const lineAt = (cs, pbs, s) => s.set === "PURCHASE_BILL" ? pbs[s.idx] : cs?.[s.party]?.[s.set]?.[s.idx];

/** ids of bills that are still alive (not deleted / cancelled) */
const aliveBills = async (ids, t) => {
    const list = [...new Set(ids.filter(Boolean).map(Number))];
    if (!list.length) return new Set();
    const rows = await BillModel.findAll({
        where: { id: { [Op.in]: list }, status: 1, billStatus: { [Op.ne]: "CANCELLED" } }, attributes: ["id"], transaction: t,
    });
    return new Set(rows.map((r) => r.id));
};

/**
 * A draft bill's items changed: lines that came in from Booking Rates get this bill's id on the
 * booking, lines taken off the bill are freed again. Returns an error message, or null.
 */
const relinkBookingLines = async (row, oldItems, newItems, t) => {
    const bk = await bookingModelOf(row.bookingModule).findByPk(row.bookingId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!bk) return null;
    const cs = obj(bk.chargeSets), pbs = arr(bk.purchaseBills);
    const oldKeys = new Set(oldItems.map((i) => srcKey(i.source)).filter(Boolean));
    const newSrc = new Map();
    newItems.forEach((i) => { const k = srcKey(i.source); if (k) newSrc.set(k, { s: i.source, item: i }); });

    const added = [...newSrc.entries()].filter(([k]) => !oldKeys.has(k));
    const alive = await aliveBills(added.map(([, v]) => lineAt(cs, pbs, v.s)?.billId), t);
    for (const [, { s, item }] of added) {
        const line = lineAt(cs, pbs, s);
        if (!line) return "The booking's rates have changed — close the bill and open it again";
        if (line.billId && Number(line.billId) !== row.id && alive.has(Number(line.billId)))
            return `${line.chargeType || "A line"} is already on another bill`;
        const marked = { ...line, billId: row.id, billNo: null, billStatus: "DRAFT_BILL" };
        if (s.set === "PURCHASE_BILL") pbs[s.idx] = marked; else cs[s.party][s.set][s.idx] = marked;
    }
    // taken off this bill → free on the booking
    const free = (l) => { if (!l || Number(l.billId) !== row.id) return l; const { billId, billNo, ...rest } = l; return { ...rest, billStatus: "DRAFT_BILL" }; };
    oldItems.forEach((i) => {
        const k = srcKey(i.source);
        if (!k || newSrc.has(k)) return;
        const s = i.source;
        if (s.set === "PURCHASE_BILL") pbs[s.idx] = free(pbs[s.idx]);
        else if (cs?.[s.party]?.[s.set]?.[s.idx]) cs[s.party][s.set][s.idx] = free(cs[s.party][s.set][s.idx]);
    });
    bk.set({ chargeSets: cs, purchaseBills: pbs, sellingCharges: cs?.FFR?.SELLING || [], purchaseCharges: cs?.FFR?.PURCHASE || [] });
    ["chargeSets", "purchaseBills", "sellingCharges", "purchaseCharges"].forEach((k) => bk.changed(k, true));
    await bk.save({ transaction: t });
    return null;
};

// POST expBill/getBookingRates  { id }  → { rates[], parties[], quotationId }
//   rates: booking lines of the same kind (selling / purchase) that are not on any live bill
//   parties: the booking's parties, for the Bill To / Delivery To dropdowns
const getBookingRates = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-billing", "exp-booking", "imp-billing", "imp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });
        const bill = req.body?.id ? await BillModel.findByPk(req.body.id) : null;
        if (!bill || Number(bill.status) === 2) return res.status(404).json({ status: 0, message: "Bill not found" });
        const bk = bill.bookingId ? await bookingModelOf(bill.bookingModule).findByPk(bill.bookingId) : null;
        if (!bk || Number(bk.status) === 2) return res.json({ status: 1, message: "No booking", data: { rates: [], parties: [], quotationId: null } });

        const d = obj(bk.details), cs = obj(bk.chargeSets);
        const set = bill.billKind === "PURCHASE" ? "PURCHASE" : "SELLING";
        // optional filter: payableBy "S" / "B" lists only that side; by default every un-billed rate is listed
        const want = `${req.body?.payableBy || ""}`.toUpperCase();
        const payableBy = want === "B" || want === "S" ? want : null;
        const lines = ["FFR", "CHA"].flatMap((party) => arr(cs?.[party]?.[set]).map((l, idx) => ({ l, source: { set, party, idx } })));
        const alive = await aliveBills(lines.map((x) => x.l.billId));
        const onThis = new Set(arr(bill.items).map((i) => srcKey(i.source)).filter(Boolean));
        // not on a live bill (already billed lines never come back), not already on this bill
        const open = lines.filter(({ l, source }) => !(l.billId && alive.has(Number(l.billId))) && !onThis.has(srcKey(source)) && `${l.chargeType || ""}`.trim());
        const mine = set === "SELLING" && payableBy ? open.filter(({ l }) => payOf(l) === payableBy) : open;
        const rates = mine.map(({ l, source }) => ({ ...calcItem({ ...l, source }), payableBy: payOf(l), party: source.party }));
        const otherSide = open.length - mine.length;

        return res.json({ status: 1, message: "Booking rates fetched", data: {
            rates, payableBy, otherSide, parties: bookingParties({ ...d, ...bk.toJSON() }), quotationId: bk.quotationId || d.quotationId || null,
        } });
    } catch (err) {
        console.error("getBookingRates:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Bills ────────────────────────────────────────────────────────────────────

// POST expBill/getBills  { filters…, limit, offset, orderBy, sortingOrder }
const getBills = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-billing", "exp-booking", "imp-billing", "imp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });

        const b = req.body || {};
        const where = { status: 1 };
        const like = (v) => ({ [Op.like]: `%${`${v}`.trim()}%` });
        ["billNo", "bookingNo", "bookingRef", "sbNo", "beNo", "hblNo", "mblNo", "invoiceNo", "containerNos", "billToName", "vendorInvoiceNo"]
            .forEach((k) => { if (`${b[k] ?? ""}`.trim()) where[k] = like(b[k]); });
        ["billKind", "party", "billType", "shipmentType", "financialYear"].forEach((k) => { if (b[k]) where[k] = b[k]; });
        const st = Array.isArray(b.billStatus) ? b.billStatus.filter(Boolean) : (b.billStatus ? [b.billStatus] : []);
        if (st.length) where.billStatus = { [Op.in]: st };
        if (b.bookingId) where.bookingId = Number(b.bookingId);
        // Export Billing lists EXP bills, Import → Billing CHA lists IMP bills
        if (b.bookingModule) where.bookingModule = modOf(b.bookingModule);
        const range = (col, from, to) => {
            if (!from && !to) return;
            where[col] = {};
            if (from) where[col][Op.gte] = from;
            if (to) where[col][Op.lte] = to;
        };
        range("billDate", b.billFrom, b.billTo);
        range("bookingDate", b.bookingFrom, b.bookingTo);

        const orderBy = LIST_ATTRIBUTES.includes(b.orderBy) ? b.orderBy : "id";
        const dir = `${b.sortingOrder || "DESC"}`.toUpperCase() === "ASC" ? "ASC" : "DESC";
        const { count, rows } = await BillModel.findAndCountAll({
            where, attributes: LIST_ATTRIBUTES, order: [[orderBy, dir], ["id", "DESC"]],
            limit: Math.min(parseInt(b.limit, 10) || 10, 200), offset: parseInt(b.offset, 10) || 0,
        });
        const data = rows.map((r) => { const j = r.toJSON(); ["netAmount", "gstAmount", "totalAmount"].forEach((k) => { j[k] = num(j[k]); }); return j; });
        return res.json({ status: 1, message: "Bills fetched", count, data });
    } catch (err) {
        console.error("getBills:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/getBill  { id }
const getBill = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        if (!can(me, "exp-billing", "exp-booking", "imp-billing", "imp-booking")) return res.status(403).json({ status: 0, message: "Access denied" });
        const row = req.body?.id ? await BillModel.findByPk(req.body.id) : null;
        if (!row || Number(row.status) === 2) return res.status(404).json({ status: 0, message: "Bill not found" });
        const data = toClient(row);
        // booking details printed on the invoice (shipper, consignee, ports, weights …)
        const bk = row.bookingId ? await bookingModelOf(row.bookingModule).findByPk(row.bookingId) : null;
        if (bk) {
            const d = obj(bk.details);
            data.printInfo = {
                shipper: bk.shipper || "", consignee: bk.consignee || "",
                portOfOrigin: bk.originPort || bk.placeOfReceipt || "", finalDestination: bk.placeOfDelivery || bk.destinationPort || "",
                packageType: bk.packageType || "", grossWt: bk.grossWt || "", wtUnit: bk.wtUnit || "KGS",
                volumeCbm: bk.volumeCbm || "", chargeWt: d.chargeWt || "", commodity: bk.commodity || d.goodsDescription || "",
                mblDate: d.mblDate || "", hblDate: d.hblDate || "",
                beNo: bk.beNo || "", igmNo: d.igmNo || d.arrivalNotice?.igmNo || "",
                // for Get Rates From Contract / Save As Contract
                originPort: bk.originPort || "", destinationPort: bk.destinationPort || "",
                shipmentType: bk.shipmentType || "", bookingDate: bk.bookingDate || "",
                noOfContainer: bk.noOfContainer || d.noOfContainer || "", bookingParty: bk.bookingParty || d.bookingParty || "",
            };
        }
        return res.json({ status: 1, message: "Bill fetched", data });
    } catch (err) {
        console.error("getBill:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const loadForChange = async (req, res, needDraft) => {
    const me = await getEmployee(req);
    if (!me) { res.status(401).json({ status: 0, message: "Unauthorized" }); return {}; }
    if (!can(me, "exp-billing", "imp-billing")) { res.status(403).json({ status: 0, message: "Access denied" }); return {}; }
    const row = req.body?.id ? await BillModel.findByPk(req.body.id) : null;
    if (!row || Number(row.status) === 2) { res.status(404).json({ status: 0, message: "Bill not found" }); return {}; }
    if (needDraft && row.billStatus !== "DRAFT_BILL") {
        res.status(400).json({ status: 0, message: `Only draft bills can be changed (this bill is ${row.billStatus.replace("_", " ").toLowerCase()})` });
        return {};
    }
    return { me, row };
};

// POST expBill/update  { id, …editable fields, items[] }   (draft bills only)
const updateBill = async (req, res) => {
    let t = null;
    try {
        const { me, row } = await loadForChange(req, res, true);
        if (!row) return;
        const b = req.body || {};
        const before = toClient(row);

        const data = { updated_by_id: me.id };
        EDITABLE.forEach((f) => {
            if (b[f] === undefined) return;
            let v = b[f];
            if (BOOLS.includes(f)) v = v === true || v === 1 || v === "1" || v === "true";
            else if (DATES.includes(f)) v = v && !isNaN(new Date(v).getTime()) ? v : null;
            else if (["estimateTdsPer", "creditPeriod", "billToCompanyId"].includes(f)) v = v === "" || v === null ? (f === "billToCompanyId" ? null : 0) : num(v);
            else if (typeof v === "string") v = v.trim() === "" ? null : v.trim();
            data[f] = v;
        });
        if (data.roundingMode && !ROUNDING.includes(`${data.roundingMode}`.toUpperCase())) data.roundingMode = "NONE";
        if (data.party && !["FFR", "CHA"].includes(data.party)) delete data.party;
        if (b.items !== undefined) data.items = arr(b.items);
        if (!arr(data.items ?? row.items).length) return res.status(400).json({ status: 0, message: "A bill needs at least one line" });
        if (data.billDate) data.financialYear = fyOf(data.billDate);

        const merged = { ...before, ...data };
        const { gstSplit, ...calc } = calcBill(merged);
        if (merged.billKind === "SELLING" && !`${merged.billToName || ""}`.trim()) return res.status(400).json({ status: 0, message: "Bill To is required" });
        if (merged.billKind === "PURCHASE" && !`${merged.billFromName || ""}`.trim()) return res.status(400).json({ status: 0, message: "Vendor (Bill From) is required" });

        // extra fields from the screen (bank account, print format, party ref, movement date …) → details
        const extra = { ...obj(row.details), gstSplit };
        ["bankAccount", "printFormat", "partyRefNo", "movementDate", "imageHead", "beNo",
         "billToThirdParty", "billToContact", "deliveryToThirdParty", "deliveryToCompanyId"].forEach((k) => { if (b[k] !== undefined) extra[k] = b[k]; });
        if (b.payableBy !== undefined) extra.payableBy = `${b.payableBy}`.toUpperCase() === "B" ? "B" : "S";
        t = await MODELS.sequelize.transaction();

        // lines moved in from / back to Booking Rates → mark / free them on the booking
        if (b.items !== undefined && row.bookingId) {
            const err = await relinkBookingLines(row, arr(row.items), calc.items, t);
            if (err) { await t.rollback(); t = null; return res.status(409).json({ status: 0, message: err }); }
        }
        await row.update({ ...data, ...calc, details: extra }, { transaction: t });
        await t.commit(); t = null;
        const after = toClient(row);
        const changes = [];
        [...EDITABLE, "netAmount", "gstAmount", "totalAmount"].forEach((k) => {
            const o = `${before[k] ?? ""}`, n = `${after[k] ?? ""}`;
            if (o !== n && !(o === "" && n === "false") && !(o === "false" && n === "")) changes.push({ field: label(k), oldValue: o, newValue: n });
        });
        if (JSON.stringify(before.items) !== JSON.stringify(after.items)) changes.push({ field: "Bill Items", oldValue: `${before.items.length} line(s)`, newValue: `${after.items.length} line(s)` });

        logActivity(req, me, { module: "EXP_BILL", action: "UPDATE", recordId: row.id, description: `Updated bill #${row.id}`, meta: changes.length ? { changes } : null });
        return res.json({ status: 1, message: "Bill saved", data: after });
    } catch (err) {
        if (t) await t.rollback().catch(() => {});
        console.error("updateBill:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/finalize  { id }  → bill number, status FINAL_BILL (no more edits)
const finalizeBill = async (req, res) => {
    let t = null;
    try {
        const { me, row } = await loadForChange(req, res, true);
        if (!row) return;
        if (!arr(row.items).length) return res.status(400).json({ status: 0, message: "A bill needs at least one line" });
        if (row.billKind === "SELLING" && !row.billToName) return res.status(400).json({ status: 0, message: "Bill To is required" });
        if (row.billKind === "PURCHASE" && !row.billFromName) return res.status(400).json({ status: 0, message: "Vendor (Bill From) is required" });
        if (!`${row.billType || ""}`.trim()) return res.status(400).json({ status: 0, message: "Select the Bill Type" });

        // a bill sent back to draft keeps its number → finalise it again with the same number
        if (row.billNo) {
            t = await MODELS.sequelize.transaction();
            await row.update({ billStatus: "FINAL_BILL", finalizedAt: new Date(), updated_by_id: me.id }, { transaction: t });
            await syncBookingLines(row, t);
            await t.commit(); t = null;
            logActivity(req, me, { module: "EXP_BILL", action: "FINALIZE", recordId: row.id, description: `Finalised bill ${row.billNo} again (same number)` });
            return res.json({ status: 1, message: `Bill ${row.billNo} finalised`, data: toClient(row) });
        }

        const prefix = row.prefix || PREFIX[row.billKind] || "NS";
        const fy = fyOf(row.billDate || today());
        for (let attempt = 0; attempt < 3; attempt++) {
            t = await MODELS.sequelize.transaction();
            try {
                const { seq, billNo } = await nextNumber(prefix, fy, t);
                await row.update({
                    prefix, financialYear: fy, billSeq: seq, billNo, billDate: row.billDate || today(),
                    billStatus: "FINAL_BILL", finalizedAt: new Date(), updated_by_id: me.id,
                }, { transaction: t });
                await syncBookingLines(row, t);
                await t.commit(); t = null;
                break;
            } catch (e) {
                await t.rollback().catch(() => {}); t = null;
                if (e?.name !== "SequelizeUniqueConstraintError" || attempt === 2) throw e;
                await row.reload();
            }
        }
        logActivity(req, me, { module: "EXP_BILL", action: "FINALIZE", recordId: row.id, description: `Finalised bill ${row.billNo}` });
        return res.json({ status: 1, message: `Bill ${row.billNo} finalised`, data: toClient(row) });
    } catch (err) {
        if (t) await t.rollback().catch(() => {});
        console.error("finalizeBill:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/markPrinted  { id }  → PRINTED_BILL (first print of a final bill)
const markPrinted = async (req, res) => {
    try {
        const { me, row } = await loadForChange(req, res, false);
        if (!row) return;
        if (row.billStatus === "FINAL_BILL") {
            await row.update({ billStatus: "PRINTED_BILL", printedAt: new Date(), updated_by_id: me.id });
            await syncBookingLines(row);
            logActivity(req, me, { module: "EXP_BILL", action: "PRINT", recordId: row.id, description: `Printed bill ${row.billNo}` });
        }
        return res.json({ status: 1, message: "OK", data: toClient(row) });
    } catch (err) {
        console.error("markPrinted:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/cancel  { id, reason }  → CANCELLED; the booking lines become billable again
const cancelBill = async (req, res) => {
    const t = await MODELS.sequelize.transaction();
    try {
        const { me, row } = await loadForChange(req, res, false);
        if (!row) { await t.rollback(); return; }
        if (row.billStatus === "CANCELLED") { await t.rollback(); return res.status(400).json({ status: 0, message: "Bill is already cancelled" }); }
        const reason = `${req.body?.reason || ""}`.trim();
        if (!reason) { await t.rollback(); return res.status(400).json({ status: 0, message: "Enter the reason for cancelling" }); }
        await row.update({ billStatus: "CANCELLED", cancelReason: reason, updated_by_id: me.id }, { transaction: t });
        await syncBookingLines(row, t);
        await t.commit();
        logActivity(req, me, { module: "EXP_BILL", action: "CANCEL", recordId: row.id, description: `Cancelled bill ${row.billNo || "#" + row.id}: ${reason}` });
        return res.json({ status: 1, message: "Bill cancelled", data: toClient(row) });
    } catch (err) {
        await t.rollback().catch(() => {});
        console.error("cancelBill:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/revertToDraft  { id, reason }  → a FINAL / PRINTED bill back to DRAFT so it can be edited.
//   It keeps its bill number; Finalise gives it back the same number.
const revertToDraft = async (req, res) => {
    const t = await MODELS.sequelize.transaction();
    try {
        const { me, row } = await loadForChange(req, res, false);
        if (!row) { await t.rollback(); return; }
        if (!["FINAL_BILL", "PRINTED_BILL"].includes(row.billStatus)) {
            await t.rollback();
            return res.status(400).json({ status: 0, message: row.billStatus === "CANCELLED" ? "A cancelled bill can't go back to draft" : "Bill is already a draft" });
        }
        const reason = `${req.body?.reason || ""}`.trim();
        if (!reason) { await t.rollback(); return res.status(400).json({ status: 0, message: "Enter the reason for editing the bill" }); }
        const was = row.billStatus;
        await row.update({ billStatus: "DRAFT_BILL", updated_by_id: me.id }, { transaction: t });
        await syncBookingLines(row, t);
        await t.commit();
        logActivity(req, me, {
            module: "EXP_BILL", action: "REVERT", recordId: row.id,
            description: `Bill ${row.billNo} back to draft (was ${was.replace("_", " ").toLowerCase()}): ${reason}`,
        });
        return res.json({ status: 1, message: `Bill ${row.billNo} is a draft again — edit it, then Finalise (same number)`, data: toClient(row) });
    } catch (err) {
        await t.rollback().catch(() => {});
        console.error("revertToDraft:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/delete  { id }  → removes a DRAFT bill for good; its booking lines become billable again
// (final / printed bills can only be cancelled, never deleted)
const deleteBill = async (req, res) => {
    const t = await MODELS.sequelize.transaction();
    try {
        const { me, row } = await loadForChange(req, res, true);
        if (!row) { await t.rollback(); return; }
        // a bill that already has a number (finalised, then sent back to draft) must stay — no gaps in the bill series
        if (row.billNo) { await t.rollback(); return res.status(400).json({ status: 0, message: `Bill ${row.billNo} already has its number — finalise it again or cancel it` }); }
        row.status = 2;                       // tells syncBookingLines to unlink the lines
        await syncBookingLines(row, t);
        await row.destroy({ transaction: t });
        await t.commit();
        logActivity(req, me, { module: "EXP_BILL", action: "DELETE", recordId: row.id, description: `Deleted draft bill #${row.id} (${row.bookingNo})` });
        return res.json({ status: 1, message: "Draft bill deleted" });
    } catch (err) {
        await t.rollback().catch(() => {});
        console.error("deleteBill:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// POST expBill/getHistory  { id }
const getHistory = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const rows = await getRecordHistory("EXP_BILL", req.body?.id);
        return res.json({ status: 1, message: "History fetched", data: rows });
    } catch (err) {
        console.error("bill getHistory:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = {
    createFromBooking, newFromBooking, getBookingRates, getBills, getBill, updateBill, finalizeBill, markPrinted, cancelBill, deleteBill, getHistory, revertToDraft,
    // exported for tests / other modules
    _calcBill: calcBill, _amountInWords: amountInWords, _fyOf: fyOf, OWN, STATUSES, ROUNDING,
};
