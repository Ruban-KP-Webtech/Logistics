// dashboard.controller.js — Home dashboard: one call that sums up the whole business for a financial year
//
//   POST dashboard/summary  { financialYear: "2026-27" }
//     → { fy, months[12], kpis[], monthly{}, modes[], prospects[], followups{}, topCustomers[],
//         recentBookings[], billsReport[], activity[] }
//
//   Sources: export + import bookings, sales / purchase bills (FINAL + PRINTED count as billed),
//            leads, enquiries, quotations.  Read-only.

const MODELS = require("../models");
const appUtil = require("../appUtil");
const { Op } = MODELS.Sequelize;

const getEmployee = async (req) => {
    const auth = req.headers["authorization"];
    if (!auth) return null;
    return appUtil.getEmployeeFromToken(auth);
};

const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const r2 = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const s = (v) => `${v ?? ""}`.trim();
const up = (v) => s(v).toUpperCase();
const plain = (r) => (r && typeof r.get === "function" ? r.get({ plain: true }) : { ...r });
const day = (v) => { if (!v) return ""; if (v instanceof Date) return v.toISOString().slice(0, 10); return s(v).slice(0, 10); };
const pct = (now, before) => (before > 0 ? r2(((now - before) / before) * 100) : now > 0 ? 100 : 0);
const notDeleted = { status: { [Op.ne]: 2 } };
const BILLED = ["FINAL_BILL", "PRINTED_BILL"];

/** "2026-27" → { from: 2026-04-01, to: 2027-03-31, start: 2026 } (default: the current FY) */
const fyRange = (fy) => {
    let start = parseInt(s(fy).slice(0, 4), 10);
    if (!start) { const n = new Date(); start = n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1; }
    return { start, from: `${start}-04-01`, to: `${start + 1}-03-31`, label: `${start}-${String(start + 1).slice(2)}` };
};
/** index 0..11 of a date inside the FY (Apr = 0), or -1 */
const monthIdx = (d, start) => {
    const v = day(d); if (!v) return -1;
    const y = +v.slice(0, 4), m = +v.slice(5, 7) - 1;
    const i = (y - start) * 12 + m - 3;
    return i >= 0 && i < 12 ? i : -1;
};
/** EXP_SEA_FCL → "SEA FCL" ; EXP_AIR → "AIR" */
const modeOf = (st) => {
    const v = up(st);
    if (v.includes("AIR")) return "AIR";
    if (v.includes("LCL")) return "SEA LCL";
    if (v.includes("FCL")) return "SEA FCL";
    return "OTHERS";
};
const MODES = ["SEA FCL", "SEA LCL", "AIR", "OTHERS"];

const getSummary = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const fy = fyRange((req.body || {}).financialYear);
        const inFy = (col) => ({ [col]: { [Op.between]: [fy.from, fy.to] } });
        const today = new Date().toISOString().slice(0, 10);
        const curIdx = Math.max(0, Math.min(11, monthIdx(today, fy.start) < 0 ? 11 : monthIdx(today, fy.start)));

        const BK_COLS = ["id", "bookingNo", "bookingDate", "bookingStatus", "shipmentType", "bookingParty", "shipper", "consignee",
                         "originPort", "destinationPort", "quotationId", "salesContact", "createdAt"];
        const [expB, impB, bills, leads, enqs, quots] = await Promise.all([
            MODELS.expBooking.findAll({ where: { ...notDeleted }, attributes: BK_COLS, order: [["id", "DESC"]], limit: 20000 }),
            MODELS.impBooking ? MODELS.impBooking.findAll({ where: { ...notDeleted }, attributes: BK_COLS, order: [["id", "DESC"]], limit: 20000 }) : [],
            MODELS.expBill.findAll({ where: { ...notDeleted }, attributes: ["id", "billKind", "billStatus", "billNo", "billDate", "billType", "billToName", "billFromName",
                "bookingModule", "bookingNo", "shipmentType", "netAmount", "gstAmount", "totalAmount", "finalizedAt", "createdAt"], order: [["id", "DESC"]], limit: 20000 }),
            MODELS.lead.findAll({ where: { status: [0, 1] }, attributes: ["id", "companyName", "prospect", "nextFollowupDate", "salesContact", "city", "createdAt", "status"], order: [["id", "DESC"]], limit: 20000 }),
            MODELS.enquiry.findAll({ where: { status: [0, 1] }, attributes: ["id", "enquiryNo", "company", "enquiryProspect", "enquiryDate", "shipmentType", "salesContact", "createdAt", "status"], order: [["id", "DESC"]], limit: 20000 }),
            MODELS.quotation.findAll({ where: { status: { [Op.ne]: 2 } }, attributes: ["id", "quotationNo", "company", "quotationDate", "shipmentType", "createdAt", "status"], order: [["id", "DESC"]], limit: 20000 }),
        ]);

        const bookings = [
            ...expB.map(plain).map((b) => ({ ...b, module: "EXP" })),
            ...impB.map(plain).map((b) => ({ ...b, module: "IMP" })),
        ].map((b) => ({ ...b, date: day(b.bookingDate) || day(b.createdAt), mode: modeOf(b.shipmentType),
                        party: b.bookingParty || (b.module === "IMP" ? b.consignee : b.shipper) || "" }));
        const fyBookings = bookings.filter((b) => b.date >= fy.from && b.date <= fy.to && up(b.bookingStatus) !== "CANCELLED");

        const allBills = bills.map(plain).map((b) => ({ ...b, date: day(b.billDate) || day(b.finalizedAt) || day(b.createdAt) }));
        const billed = allBills.filter((b) => BILLED.includes(b.billStatus) && b.date >= fy.from && b.date <= fy.to);
        const sales = billed.filter((b) => b.billKind === "SELLING");
        const purchases = billed.filter((b) => b.billKind === "PURCHASE");

        const L = leads.map(plain), E = enqs.map(plain), Q = quots.map(plain);
        const fyOf = (arr, col) => arr.filter((x) => { const d = day(x[col]) || day(x.createdAt); return d >= fy.from && d <= fy.to; });
        const fyLeads = fyOf(L, "createdAt"), fyEnqs = fyOf(E, "enquiryDate"), fyQuots = fyOf(Q, "quotationDate");

        // ── monthly series (Apr → Mar) ──
        const zero = () => Array(12).fill(0);
        const m = { exportBookings: zero(), importBookings: zero(), quotations: zero(), enquiries: zero(), leads: zero(),
                    revenue: zero(), cost: zero(), bookings: zero(), converted: zero() };
        fyBookings.forEach((b) => { const i = monthIdx(b.date, fy.start); if (i < 0) return;
            m.bookings[i]++; (b.module === "IMP" ? m.importBookings : m.exportBookings)[i]++; if (b.quotationId) m.converted[i]++; });
        sales.forEach((b) => { const i = monthIdx(b.date, fy.start); if (i >= 0) m.revenue[i] += num(b.netAmount); });
        purchases.forEach((b) => { const i = monthIdx(b.date, fy.start); if (i >= 0) m.cost[i] += num(b.netAmount); });
        fyQuots.forEach((q) => { const i = monthIdx(q.quotationDate || q.createdAt, fy.start); if (i >= 0) m.quotations[i]++; });
        fyEnqs.forEach((q) => { const i = monthIdx(q.enquiryDate || q.createdAt, fy.start); if (i >= 0) m.enquiries[i]++; });
        fyLeads.forEach((q) => { const i = monthIdx(q.createdAt, fy.start); if (i >= 0) m.leads[i]++; });
        m.revenue = m.revenue.map(r2); m.cost = m.cost.map(r2);
        const profitSeries = m.revenue.map((v, i) => r2(v - m.cost[i]));
        const convSeries = m.quotations.map((q, i) => (q ? r2((m.converted[i] / q) * 100) : 0));

        const sum = (a) => r2(a.reduce((t, v) => t + v, 0));
        const mom = (a) => pct(a[curIdx] || 0, curIdx > 0 ? a[curIdx - 1] || 0 : 0);   // this month vs last month
        const revenue = sum(m.revenue), cost = sum(m.cost);
        const quotCount = fyQuots.length;
        const fromQuote = fyBookings.filter((b) => b.quotationId).length;

        const kpis = [
            { key: "bookings", label: "Total Bookings", value: fyBookings.length, format: "count", icon: "ri-ship-2-line", color: "primary",
              change: mom(m.bookings), spark: m.bookings, sub: `${m.exportBookings.reduce((a, b) => a + b, 0)} export · ${m.importBookings.reduce((a, b) => a + b, 0)} import`, route: "/exp-booking" },
            { key: "revenue", label: "Total Revenue", value: revenue, format: "money", icon: "ri-wallet-3-line", color: "secondary",
              change: mom(m.revenue), spark: m.revenue, sub: `${sales.length} sales bills`, route: "/exp-billing" },
            { key: "profit", label: "Gross Profit", value: r2(revenue - cost), format: "money", icon: "ri-funds-line", color: "success",
              change: mom(profitSeries), spark: profitSeries, sub: revenue ? `${r2(((revenue - cost) / revenue) * 100)}% margin` : "no billed revenue yet", route: "/custom-report" },
            { key: "conversion", label: "Quote → Booking", value: quotCount ? r2((fromQuote / quotCount) * 100) : 0, format: "pct", icon: "ri-exchange-funds-line", color: "info",
              change: mom(convSeries), spark: convSeries, sub: `${fromQuote} of ${quotCount} quotations booked`, route: "/quotation" },
        ];

        // ── shipments by mode (export vs import) ──
        const modes = MODES.map((mode) => {
            const all = fyBookings.filter((b) => b.mode === mode);
            const thisM = all.filter((b) => monthIdx(b.date, fy.start) === curIdx).length;
            const lastM = curIdx > 0 ? all.filter((b) => monthIdx(b.date, fy.start) === curIdx - 1).length : 0;
            return { mode, total: all.length, export: all.filter((b) => b.module === "EXP").length, import: all.filter((b) => b.module === "IMP").length,
                     change: pct(thisM, lastM) };
        });

        // ── prospects (leads + enquiries) ──
        const pros = {};
        [...fyLeads.map((x) => ({ p: up(x.prospect) || "NOT SET", t: "lead" })), ...fyEnqs.map((x) => ({ p: up(x.enquiryProspect) || "NOT SET", t: "enq" }))]
            .forEach(({ p, t }) => { pros[p] = pros[p] || { prospect: p, leads: 0, enquiries: 0 }; pros[p][t === "lead" ? "leads" : "enquiries"]++; });
        const ORDER = ["HOT", "WARM", "COLD", "LOST", "NOT SET"];
        const prospects = Object.values(pros).sort((a, b) => (ORDER.indexOf(a.prospect) + 99 * (ORDER.indexOf(a.prospect) < 0)) - (ORDER.indexOf(b.prospect) + 99 * (ORDER.indexOf(b.prospect) < 0)));

        // ── follow-ups (open leads) ──
        const fu = L.filter((x) => Number(x.status) === 1 && day(x.nextFollowupDate))
            .map((x) => ({ id: x.id, name: x.companyName, prospect: up(x.prospect), date: day(x.nextFollowupDate), city: x.city || "", salesContact: x.salesContact || "" }))
            .sort((a, b) => a.date.localeCompare(b.date));
        const followups = {
            today: fu.filter((x) => x.date === today).slice(0, 8),
            upcoming: fu.filter((x) => x.date > today).slice(0, 8),
            overdue: fu.filter((x) => x.date < today).reverse().slice(0, 8),
            counts: { today: fu.filter((x) => x.date === today).length, upcoming: fu.filter((x) => x.date > today).length, overdue: fu.filter((x) => x.date < today).length },
        };

        // ── top customers by billed revenue ──
        const cust = {};
        sales.forEach((b) => { const k = up(b.billToName) || "—"; cust[k] = cust[k] || { name: k, amount: 0, bills: 0 }; cust[k].amount += num(b.netAmount); cust[k].bills++; });
        const topCustomers = Object.values(cust).map((c) => ({ ...c, amount: r2(c.amount) })).sort((a, b) => b.amount - a.amount).slice(0, 7);

        // ── recent bookings (newest first; the page filters Today / Week / Year) ──
        const recentBookings = bookings.filter((b) => up(b.bookingStatus) !== "CANCELLED")
            .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.id - a.id).slice(0, 60)
            .map((b) => ({ id: b.id, module: b.module, bookingNo: b.bookingNo || "", date: b.date, party: b.party, mode: b.mode,
                           route: `${s(b.originPort).replace(/\(.*$/, "")} → ${s(b.destinationPort).replace(/\(.*$/, "")}`, status: up(b.bookingStatus) || "DRAFT" }));

        // ── bills report (latest bills of the FY) ──
        const billsReport = allBills.filter((b) => b.date >= fy.from && b.date <= fy.to).slice(0, 100)
            .map((b) => ({ id: b.id, billNo: b.billNo || "", kind: b.billKind, module: b.bookingModule, bookingNo: b.bookingNo || "",
                           party: b.billKind === "PURCHASE" ? (b.billFromName || b.billToName || "") : (b.billToName || ""),
                           billType: b.billType || "", status: b.billStatus, date: b.date, amount: r2(b.totalAmount) }));

        // ── recent activity (across modules) ──
        const ev = [];
        L.slice(0, 15).forEach((x) => ev.push({ type: "lead", title: "New Lead", text: `${x.companyName || "A lead"} added${x.city ? ` from ${x.city}` : ""}`, at: x.createdAt }));
        E.slice(0, 15).forEach((x) => ev.push({ type: "enquiry", title: "Enquiry", text: `${x.enquiryNo || "Enquiry"} — ${x.company || ""}`, at: x.createdAt }));
        Q.slice(0, 15).forEach((x) => ev.push({ type: "quotation", title: "Quotation", text: `${x.quotationNo || "Quotation"} sent to ${x.company || ""}`, at: x.createdAt }));
        bookings.slice(0, 30).forEach((x) => ev.push({ type: "booking", title: x.module === "IMP" ? "Import Booking" : "Export Booking",
            text: `${x.bookingNo || "Draft booking"} — ${x.party || ""}${x.bookingStatus ? ` (${up(x.bookingStatus)})` : ""}`, at: x.createdAt }));
        allBills.filter((b) => BILLED.includes(b.billStatus)).slice(0, 15).forEach((b) => ev.push({ type: "bill", title: b.billKind === "PURCHASE" ? "Purchase Bill" : "Bill Finalised",
            text: `${b.billNo || ""} — ${b.billToName || b.billFromName || ""} · ₹${Math.round(num(b.totalAmount)).toLocaleString("en-IN")}`, at: b.finalizedAt || b.createdAt }));
        const activity = ev.filter((e) => e.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8);

        // ── needs your attention (to-do) ──
        const billedNos = new Set(allBills.filter((b) => b.billKind === "SELLING" && b.billStatus !== "CANCELLED_BILL").map((b) => `${b.bookingModule || "EXP"}:${up(b.bookingNo)}`));
        const confirmed = bookings.filter((b) => ["CONFIRMED", "CLOSED"].includes(up(b.bookingStatus)) && b.bookingNo);
        const unbilledExp = confirmed.filter((b) => b.module === "EXP" && !billedNos.has(`EXP:${up(b.bookingNo)}`)).length;
        const unbilledImp = confirmed.filter((b) => b.module === "IMP" && !billedNos.has(`IMP:${up(b.bookingNo)}`)).length;
        const old = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
        const staleDrafts = bookings.filter((b) => !b.bookingNo && up(b.bookingStatus || "DRAFT") === "DRAFT" && b.date && b.date <= old);
        const draftBills = allBills.filter((b) => b.billStatus === "DRAFT_BILL");
        const todos = [
            { n: followups.counts.overdue, text: `${followups.counts.overdue} follow-up${followups.counts.overdue === 1 ? "" : "s"} overdue`, icon: "ri-alarm-warning-line", cls: "danger", link: "/leads" },
            { n: followups.counts.today, text: `${followups.counts.today} follow-up${followups.counts.today === 1 ? "" : "s"} due today`, icon: "ri-calendar-todo-line", cls: "warning", link: "/leads" },
            { n: unbilledExp, text: `${unbilledExp} confirmed export booking${unbilledExp === 1 ? "" : "s"} not billed yet`, icon: "ri-bill-line", cls: "primary", link: "/exp-booking" },
            { n: unbilledImp, text: `${unbilledImp} confirmed import booking${unbilledImp === 1 ? "" : "s"} not billed yet`, icon: "ri-bill-line", cls: "info", link: "/imp-booking" },
            { n: draftBills.length, text: `${draftBills.length} draft bill${draftBills.length === 1 ? "" : "s"} to finalise`, icon: "ri-draft-line", cls: "secondary", link: "/exp-billing" },
            { n: staleDrafts.length, text: `${staleDrafts.length} draft booking${staleDrafts.length === 1 ? "" : "s"} older than 3 days`, icon: "ri-time-line", cls: "warning",
              link: staleDrafts.filter((b) => b.module === "IMP").length > staleDrafts.length / 2 ? "/imp-booking" : "/exp-booking" },
        ].filter((t) => t.n > 0);

        const months = Array.from({ length: 12 }, (_, i) => new Date(fy.start, 3 + i, 1).toLocaleString("en", { month: "short" }));

        return res.json({ status: 1, message: "Dashboard", data: {
            fy: fy.label, months, curIdx, kpis, monthly: { ...m, profit: profitSeries }, modes, prospects, followups,
            topCustomers, recentBookings, billsReport, activity, todos,
            counts: { leads: fyLeads.length, enquiries: fyEnqs.length, quotations: quotCount, bookings: fyBookings.length,
                      pendingBills: allBills.filter((b) => b.billStatus === "DRAFT_BILL").length },
        } });
    } catch (err) {
        console.error("dashboard.getSummary:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

/**
 * POST notifications/latest  { since?: ISO time the user last opened the bell }
 *   → { items: [{ type, title, message, at, link, query? }], unread }
 * Built from the data itself (no notifications table): new leads / enquiries / quotations, bookings,
 * finalised bills, draft bills waiting and follow-ups due today or overdue — last 14 days, newest first.
 * "Read" is the user's own last-opened time (kept in the browser), so nothing is written here.
 */
const getNotifications = async (req, res) => {
    try {
        const me = await getEmployee(req);
        if (!me) return res.status(401).json({ status: 0, message: "Unauthorized" });
        const since = (req.body || {}).since ? new Date(req.body.since) : null;
        const from = new Date(Date.now() - 14 * 864e5);
        const today = new Date().toISOString().slice(0, 10);
        const recent = { createdAt: { [Op.gte]: from } };

        const [leads, enqs, quots, expB, impB, bills, due] = await Promise.all([
            MODELS.lead.findAll({ where: { ...recent, status: [0, 1] }, attributes: ["id", "companyName", "city", "createdAt"], order: [["id", "DESC"]], limit: 20 }),
            MODELS.enquiry.findAll({ where: { ...recent, status: [0, 1] }, attributes: ["id", "enquiryNo", "company", "shipmentType", "createdAt"], order: [["id", "DESC"]], limit: 20 }),
            MODELS.quotation.findAll({ where: { ...recent, status: { [Op.ne]: 2 } }, attributes: ["id", "quotationNo", "company", "createdAt"], order: [["id", "DESC"]], limit: 20 }),
            MODELS.expBooking.findAll({ where: { updatedAt: { [Op.gte]: from }, ...notDeleted }, attributes: ["id", "bookingNo", "bookingStatus", "bookingParty", "shipmentType", "createdAt", "updatedAt"], order: [["updatedAt", "DESC"]], limit: 20 }),
            MODELS.impBooking ? MODELS.impBooking.findAll({ where: { updatedAt: { [Op.gte]: from }, ...notDeleted }, attributes: ["id", "bookingNo", "bookingStatus", "bookingParty", "consignee", "createdAt", "updatedAt"], order: [["updatedAt", "DESC"]], limit: 20 }) : [],
            MODELS.expBill.findAll({ where: { [Op.or]: [{ finalizedAt: { [Op.gte]: from } }, { billStatus: "DRAFT_BILL", createdAt: { [Op.gte]: from } }], ...notDeleted },
                attributes: ["id", "billNo", "billKind", "billStatus", "billToName", "billFromName", "bookingNo", "bookingModule", "totalAmount", "finalizedAt", "createdAt"], order: [["id", "DESC"]], limit: 25 }),
            MODELS.lead.findAll({ where: { status: 1, nextFollowupDate: { [Op.lte]: today, [Op.ne]: null } }, attributes: ["id", "companyName", "nextFollowupDate", "prospect"], order: [["nextFollowupDate", "DESC"]], limit: 15 }),
        ]);

        const items = [];
        leads.map(plain).forEach((x) => items.push({ type: "lead", title: "New lead", message: `${x.companyName || "A lead"}${x.city ? ` · ${x.city}` : ""}`, at: x.createdAt, link: "/leads" }));
        enqs.map(plain).forEach((x) => items.push({ type: "enquiry", title: "New enquiry", message: `${x.enquiryNo || ""} — ${x.company || ""}`, at: x.createdAt, link: "/enquiry" }));
        quots.map(plain).forEach((x) => items.push({ type: "quotation", title: "Quotation created", message: `${x.quotationNo || ""} for ${x.company || ""}`, at: x.createdAt, link: "/quotation" }));
        [...expB.map(plain).map((b) => ({ ...b, m: "EXP" })), ...impB.map(plain).map((b) => ({ ...b, m: "IMP" }))].forEach((b) => {
            const st = up(b.bookingStatus);
            const isNew = Math.abs(new Date(b.updatedAt) - new Date(b.createdAt)) < 60000;
            if (!isNew && !["CONFIRMED", "CANCELLED", "CLOSED"].includes(st)) return;      // only new bookings and status changes
            items.push({ type: st === "CANCELLED" ? "cancel" : "booking",
                title: isNew ? `New ${b.m === "IMP" ? "import" : "export"} booking` : `Booking ${st.toLowerCase()}`,
                message: `${b.bookingNo || "Draft booking"} — ${b.bookingParty || b.consignee || ""}`, at: isNew ? b.createdAt : b.updatedAt,
                link: b.m === "IMP" ? "/imp-booking" : "/exp-booking" });
        });
        bills.map(plain).forEach((b) => {
            const draft = b.billStatus === "DRAFT_BILL";
            items.push({ type: draft ? "draft" : "bill", title: draft ? "Draft bill waiting" : (b.billKind === "PURCHASE" ? "Purchase bill finalised" : "Bill finalised"),
                message: `${b.billNo || b.bookingNo || ""} — ${b.billToName || b.billFromName || ""}${draft ? "" : ` · ₹${Math.round(num(b.totalAmount)).toLocaleString("en-IN")}`}`,
                at: draft ? b.createdAt : b.finalizedAt, link: b.bookingModule === "IMP" ? "/imp-billing" : "/exp-billing",
                query: b.bookingNo ? { bookingNo: b.bookingNo, bill: b.id } : null });
        });
        due.map(plain).forEach((x) => {
            const d = day(x.nextFollowupDate), late = d < today;
            items.push({ type: late ? "overdue" : "followup", title: late ? "Follow-up overdue" : "Follow-up today",
                message: `${x.companyName || ""}${late ? ` · due ${d.split("-").reverse().join("-")}` : ""}`, at: `${today}T03:30:00.000Z`, link: "/leads" });
        });

        const list = items.filter((i) => i.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 30)
            .map((i) => ({ ...i, unread: !since || isNaN(since) ? true : new Date(i.at) > since }));
        return res.json({ status: 1, data: { items: list, unread: list.filter((i) => i.unread).length } });
    } catch (err) {
        console.error("notifications:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

module.exports = { getSummary, getNotifications };
