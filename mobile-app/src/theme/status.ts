// src/theme/status.ts
// Angular equivalent: the SCSS colour map + the *ngClass rating logic in your
// dashboard template, moved into plain TS so the same rules drive every screen.

export const STATUS = {
  good: "#0ca30c",
  info: "#2563eb",
  warning: "#fab219",
  serious: "#ec835a",
  critical: "#d03b3b",
  muted: "#6b7280",
} as const;

// Older files (StatTile) import the lowercase name — keep both working.
export const status = STATUS;

export type Severity = keyof typeof STATUS;

/** Mix a hex colour with white. amount 0 = original, 1 = white. */
function mixWhite(hex: string, amount: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const m = (c: number) => Math.round(c + (255 - c) * amount);
  const hx = (c: number) => m(c).toString(16).padStart(2, "0");
  return `#${hx(r)}${hx(g)}${hx(b)}`;
}

export function severityColor(s: Severity): string {
  return STATUS[s] ?? STATUS.muted;
}

/** Track = a lighter step of the fill's OWN hue, not grey. */
export function severityTrack(s: Severity): string {
  return mixWhite(STATUS[s] ?? STATUS.muted, 0.86);
}

/** Soft background for pills. */
export function severityTint(s: Severity): string {
  return mixWhite(STATUS[s] ?? STATUS.muted, 0.9);
}

export function severityIcon(s: Severity): any {
  switch (s) {
    case "good":
      return "checkmark-circle";
    case "info":
      return "information-circle";
    case "warning":
      return "alert-circle";
    case "serious":
      return "warning";
    case "critical":
      return "close-circle";
    default:
      return "remove";
  }
}

/* ---------------- delivery-score bands ---------------- */

export type PerfBand = "excellent" | "ontrack" | "attention" | "risk" | "none";

/** Matches your web thresholds: ticks at 50 / 75 / 90. */
export function bandOf(score: number | null | undefined): PerfBand {
  if (score === null || score === undefined || !Number.isFinite(score))
    return "none";
  if (score >= 90) return "excellent";
  if (score >= 75) return "ontrack";
  if (score >= 50) return "attention";
  return "risk";
}

export function bandSeverity(b: PerfBand): Severity {
  switch (b) {
    case "excellent":
      return "good";
    case "ontrack":
      return "info";
    case "attention":
      return "serious";
    case "risk":
      return "critical";
    default:
      return "muted";
  }
}

export function bandLabel(b: PerfBand): string {
  switch (b) {
    case "excellent":
      return "Excellent";
    case "ontrack":
      return "On Track";
    case "attention":
      return "Needs Attention";
    case "risk":
      return "At Risk";
    default:
      return "No data";
  }
}

export function bandColor(b: PerfBand): string {
  return severityColor(bandSeverity(b));
}
export function bandTrack(b: PerfBand): string {
  return severityTrack(bandSeverity(b));
}
export function bandTint(b: PerfBand): string {
  return severityTint(bandSeverity(b));
}
export function bandIcon(b: PerfBand): any {
  return severityIcon(bandSeverity(b));
}
