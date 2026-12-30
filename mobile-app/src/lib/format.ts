/** DatePipe 'dd/MM/yyyy' */
export function formatDate(value: unknown, fallback = "—"): string {
  if (!value) return fallback;
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`; // dd-MM-yyyy, as the web DatePipe
}

/** DatePipe 'yyyy-MM-dd' — what your API stores. Local parts, NOT toISOString(). */
export function toApiDate(d: Date | null): string {
  if (!d) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** API string -> Date for the picker. */
export function fromApiDate(value: unknown): Date | null {
  if (!value) return null;
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Angular: {{ x | currency:'INR' }} → ₹1,23,456.00 */
export function formatINR(value: unknown): string {
  const n = Number(value ?? 0);
  if (Number.isNaN(n)) return "₹0.00";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
    }).format(n);
  } catch {
    return `₹${n.toFixed(2)}`;
  }
}

/** Angular: {{ x | currency:' ':'symbol':'1.2-2' }} → 1,23,456.00 (no symbol) */
export function formatMoney(value: unknown): string {
  const n = Number(value ?? 0);
  if (Number.isNaN(n)) return "0.00";
  try {
    return new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return n.toFixed(2);
  }
}

/** DatePipe 'dd-MM-yyyy' — the print template's format. */
export function formatPrintDate(value: unknown): string {
  if (!value) return "-";
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return "-";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
}

/** Angular: {{ x | date:'medium' }} → 23 Sep 2026, 4:58 pm */
export function formatDateTime(value: unknown, fallback = "—"): string {
  if (!value) return fallback;
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return fallback;
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}
