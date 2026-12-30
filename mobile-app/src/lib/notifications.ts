// In-app notifications, built on the phone.
//
// The backend has no notification table or endpoint (the web header
// calls unreadCount / markAllRead, which 404). So the bell is filled from
// data the app can already read, using the rules the backend's own daily
// job (jobs/leadFollowupReminder.job.js) and the web dashboard use:
//   • leads / enquiries / quotations whose next follow-up is today or overdue
//   • export contracts that expire within the next 7 days
// Only modules the user has permission for are read. Read/unread is kept on
// the device.

import { getContracts } from "@/api/exports";
import { fetchEnquiries, fetchLeads, fetchQuotations } from "@/api/sales";

export type AppNotification = {
  /** Stable per item and date, so a re-scheduled follow-up shows again. */
  key: string;
  type: "lead" | "enquiry" | "quotation" | "contract";
  title: string;
  message: string;
  /** YYYY-MM-DD the item is about. */
  date: string;
  overdue: boolean;
  route: string;
  recordId?: number;
};

export function todayYmd(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const ymd = (v: unknown) => `${v ?? ""}`.slice(0, 10);

function addDays(base: string, n: number): string {
  const [y, m, d] = base.split("-").map(Number);
  return todayYmd(new Date(y, m - 1, d + n));
}

export type Upcoming = { type: AppNotification["type"]; id: number; name: string; date: string; route: string };

/**
 * Reads the follow-up sources once and returns both what is due now (the
 * bell) and what is coming up (local reminders to schedule).
 */
export async function collect(can: (module: string) => boolean): Promise<{ due: AppNotification[]; upcoming: Upcoming[] }> {
  const today = todayYmd();
  const due: AppNotification[] = [];
  const upcoming: Upcoming[] = [];

  const push = (type: Upcoming["type"], id: number | undefined, name: string, date: string, route: string, what: string) => {
    if (!id || !date) return;
    if (date <= today) {
      due.push({
        key: `${type}-${id}-${date}`,
        type,
        title: date < today ? `${what} overdue` : `${what} due today`,
        message: name,
        date,
        overdue: date < today,
        route,
        recordId: id,
      });
    } else {
      upcoming.push({ type, id, name, date, route });
    }
  };

  const jobs: Promise<void>[] = [];

  if (can("leads")) {
    jobs.push(
      fetchLeads(1, 200, { status: 1 }).then((r) =>
        r.data.forEach((l) => push("lead", l.id, l.companyName || "Lead", ymd(l.nextFollowupDate), "/leads", "Lead follow-up")),
      ),
    );
  }
  if (can("enquiry")) {
    jobs.push(
      fetchEnquiries(1, 200, { status: 1 }).then((r) =>
        r.data.forEach((e) =>
          push("enquiry", e.id, [e.enquiryNo, e.company].filter(Boolean).join(" · ") || "Enquiry", ymd(e.nextFollowupDate), "/enquiries", "Enquiry follow-up"),
        ),
      ),
    );
  }
  if (can("quotation")) {
    jobs.push(
      fetchQuotations(1, 200, { status: 1 }).then((r) =>
        r.data.forEach((q) =>
          push("quotation", q.id, [q.quotationNo, q.company].filter(Boolean).join(" · ") || "Quotation", ymd(q.nextFollowupDate), "/quotations", "Quotation follow-up"),
        ),
      ),
    );
  }
  if (can("exp-contract")) {
    jobs.push(
      getContracts({ validity: "ACTIVE" }).then((r) => {
        const soon = addDays(today, 7);
        r.rows.forEach((c) => {
          const to = ymd(c.validTo);
          if (!c.id || !to || to < today || to > soon) return;
          due.push({
            key: `contract-${c.id}-${to}`,
            type: "contract",
            title: to === today ? "Contract expires today" : "Contract expiring soon",
            message: `${c.contractNo ?? ""} ${c.company ?? ""} — valid to ${to}`.trim(),
            date: to,
            overdue: false,
            route: "/more/contracts",
            recordId: c.id,
          });
        });
      }),
    );
  }

  // One failing module must not empty the whole bell.
  await Promise.allSettled(jobs);

  due.sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date < b.date ? 1 : -1));
  upcoming.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { due, upcoming };
}
