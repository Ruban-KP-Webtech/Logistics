// leadFollowupReminder.job.js — daily mail to each employee whose leads have a follow-up today.
//
//  • Runs every day at REMINDER_TIME (default 08:30, India time) and once ~1 minute after the
//    server starts (so a day isn't missed when the server was off at 08:30).
//  • "Follow-up today" = the lead's Next Followup Date is today, or one of its Progress Updates
//    has Next Followup Date today. Only open leads (status 1).
//  • The mail goes to the employee who created the lead (created_by_id), one mail per employee
//    listing all their leads due today. Template: app/controllers/views/leadFollowupReminder.hbs
//  • No duplicates: each lead is first claimed in lead_followup_reminders (UNIQUE leadId + date).
//    A lead already claimed today is skipped. If the mail fails, the claim is removed so the
//    next run can try again.
//
//  .env:  SMTP_USER / SMTP_PASS (same as password reset), FRONTEND_URL,
//         REMINDER_TIME=08:30, REMINDER_TZ=Asia/Kolkata, REMINDER_ENABLED=false to switch off.

"use strict";

const path       = require("path");
const schedule   = require("node-schedule");
const moment     = require("moment-timezone");
const nodemailer = require("nodemailer");
const hbs        = require("nodemailer-express-handlebars");
const { Op }     = require("sequelize");
const MODELS     = require("../models");

const TZ = process.env.REMINDER_TZ || "Asia/Kolkata";
const [HH, MM] = `${process.env.REMINDER_TIME || "08:30"}`.split(":").map((x) => parseInt(x, 10));

let transporter = null;
const mailer = () => {
    if (transporter) return transporter;
    transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: Number(process.env.SMTP_PORT || 465),
        secure: `${process.env.SMTP_SECURE ?? "true"}` !== "false",
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        tls: { rejectUnauthorized: false },
    });
    transporter.use("compile", hbs({
        viewEngine: { defaultLayout: false, partialsDir: path.join(__dirname, "../controllers/views/") },
        viewPath: path.join(__dirname, "../controllers/views/"),
        extName: ".hbs",
    }));
    return transporter;
};

const parseList = (v) => {
    if (Array.isArray(v)) return v;
    if (typeof v === "string" && v.trim()) { try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; } }
    return [];
};
const isUnique = (e) => e && (e.name === "SequelizeUniqueConstraintError" || e.original?.code === "ER_DUP_ENTRY");

/**
 * Finds today's follow-ups and mails them.
 * @param {{ dryRun?: boolean, date?: string }} opts  dryRun = list only, nothing claimed or sent
 * @returns {Promise<{ date, employees: [{ employeeId, email, leads: [...], status }] }>}
 */
const runLeadFollowupReminders = async (opts = {}) => {
    const { lead: Lead, leadFollowup: Followup, employee: Employee, leadFollowupReminder: Reminder } = MODELS;
    const today = opts.date || moment().tz(TZ).format("YYYY-MM-DD");

    // leads due today: on the lead itself, or on one of its progress updates
    const viaFollowups = await Followup.findAll({ where: { nextFollowupDate: today, status: { [Op.ne]: 2 } }, attributes: ["leadId"] });
    const ids = [...new Set(viaFollowups.map((f) => f.leadId))];
    const leads = await Lead.findAll({
        where: { status: 1, [Op.or]: [{ nextFollowupDate: today }, ...(ids.length ? [{ id: { [Op.in]: ids } }] : [])] },
        order: [["companyName", "ASC"]],
    });
    if (!leads.length) return { date: today, employees: [] };

    // already reminded today → skip
    const done = await Reminder.findAll({ where: { reminderDate: today, leadId: { [Op.in]: leads.map((l) => l.id) } }, attributes: ["leadId"] });
    const doneIds = new Set(done.map((d) => d.leadId));
    const due = leads.filter((l) => !doneIds.has(l.id) && l.created_by_id);

    // latest progress update per lead (shown in the mail)
    const lastFu = {};
    if (due.length) {
        const fus = await Followup.findAll({ where: { leadId: { [Op.in]: due.map((l) => l.id) }, status: { [Op.ne]: 2 } }, order: [["visitDate", "DESC"], ["id", "DESC"]] });
        fus.forEach((f) => { if (!lastFu[f.leadId]) lastFu[f.leadId] = f; });
    }

    // group by the employee who created the lead
    const empIds = [...new Set(due.map((l) => l.created_by_id))];
    const emps = empIds.length ? await Employee.findAll({ where: { id: { [Op.in]: empIds }, status: 1 }, attributes: ["id", "firstname", "lastname", "email"] }) : [];
    const empById = Object.fromEntries(emps.map((e) => [e.id, e]));
    const groups = {};
    due.forEach((l) => { if (empById[l.created_by_id]?.email) (groups[l.created_by_id] = groups[l.created_by_id] || []).push(l); });

    const out = { date: today, employees: [] };
    const nice = moment.tz(today, TZ).format("DD-MM-YYYY");
    const leadsUrl = `${(process.env.FRONTEND_URL || "").replace(/\/$/, "")}/leads`;

    for (const [empId, list] of Object.entries(groups)) {
        const emp = empById[empId];
        const rows = list.map((l) => {
            const contacts = parseList(l.contacts);
            const key = contacts.find((c) => c.keyPerson) || contacts[0] || {};
            const fu = lastFu[l.id];
            return {
                leadId: l.id, companyName: l.companyName, city: l.city || "",
                contactName: key.name || fu?.contactPerson || "", contactPhone: [key.countryCode, key.phone].filter(Boolean).join(" "),
                lastActivity: fu?.callActivity || "", lastDate: fu?.visitDate ? moment(fu.visitDate).format("DD-MM-YYYY") : "",
                nextAction: fu?.nextAction || "", prospect: l.prospect || "",
            };
        });
        const entry = { employeeId: Number(empId), email: emp.email, leads: rows.map((r) => r.companyName), status: "listed" };
        out.employees.push(entry);
        if (opts.dryRun) continue;

        // claim each lead for today — a lead someone else already claimed is dropped
        const claimed = [];
        for (const r of rows) {
            try {
                const c = await Reminder.create({ leadId: r.leadId, employeeId: Number(empId), reminderDate: today, email: emp.email });
                claimed.push({ row: r, claim: c });
            } catch (e) {
                if (!isUnique(e)) console.error("leadFollowupReminder claim:", e.message);
            }
        }
        if (!claimed.length) { entry.status = "already sent"; continue; }

        try {
            await mailer().sendMail({
                from: `"${process.env.MAIL_FROM_NAME || "Logistics CRM"}" <${process.env.SMTP_USER}>`,
                to: emp.email,
                subject: `Follow-up reminder: ${claimed.length} lead${claimed.length > 1 ? "s" : ""} today (${nice})`,
                template: "leadFollowupReminder",
                context: {
                    name: `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || emp.email,
                    date: nice, count: claimed.length, plural: claimed.length > 1,
                    leads: claimed.map((c) => c.row), leadsUrl, appName: process.env.MAIL_FROM_NAME || "Logistics CRM",
                },
            });
            await Reminder.update({ sentAt: new Date() }, { where: { id: { [Op.in]: claimed.map((c) => c.claim.id) } } });
            entry.status = "sent"; entry.leads = claimed.map((c) => c.row.companyName);
            console.log(`[reminder] ${nice}: mailed ${emp.email} — ${claimed.length} lead(s)`);
        } catch (e) {
            // give the leads back so the next run retries them
            await Reminder.destroy({ where: { id: { [Op.in]: claimed.map((c) => c.claim.id) } } }).catch(() => {});
            entry.status = `failed: ${e.message}`;
            console.error(`[reminder] mail to ${emp.email} failed:`, e.message);
        }
    }
    return out;
};

let started = false;
const start = () => {
    if (started || `${process.env.REMINDER_ENABLED ?? "true"}` === "false") return;
    started = true;
    const rule = new schedule.RecurrenceRule();
    rule.hour = Number.isFinite(HH) ? HH : 8;
    rule.minute = Number.isFinite(MM) ? MM : 30;
    rule.tz = TZ;
    schedule.scheduleJob("lead-followup-reminders", rule, () => {
        runLeadFollowupReminders().catch((e) => console.error("[reminder] run failed:", e.message));
    });
    // catch-up a minute after start-up (claims stop this from re-sending what 08:30 already sent)
    setTimeout(() => {
        const now = moment().tz(TZ);
        if (now.hours() * 60 + now.minutes() >= rule.hour * 60 + rule.minute)
            runLeadFollowupReminders().catch((e) => console.error("[reminder] start-up run failed:", e.message));
    }, 60 * 1000);
    console.log(`[reminder] lead follow-up reminders scheduled daily at ${String(rule.hour).padStart(2, "0")}:${String(rule.minute).padStart(2, "0")} ${TZ}`);
};

module.exports = { start, runLeadFollowupReminders };
