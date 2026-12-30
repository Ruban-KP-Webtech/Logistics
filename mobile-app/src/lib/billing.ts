// services/billing/billing-util.ts — bill maths for the Export Billing
// screen. Mirrors the server (expBill.controller.js recalculates on save).

export const OWN_STATE = "TAMIL NADU";

const num = (v: any) => {
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : n;
};
export const r2 = (n: any) => Math.round((num(n) + Number.EPSILON) * 100) / 100;

/** one line: LC = local (INR); FC = foreign currency (0 for INR lines) */
export function calcItem<T extends Record<string, any>>(src: T): T {
  const it: any = { ...src };
  const units = num(it.noOfUnits) || 1;
  const rate = num(it.ratePerUnit);
  const ex = num(it.exchangeRate) || 1;
  const tax = num(it.taxPct);
  const cur = `${it.currency || "INR"}`.toUpperCase();
  const fc = cur !== "INR";
  it.currency = cur;
  if (!fc) it.exchangeRate = 1;
  it.netFc = fc ? r2(rate * units) : 0;
  it.netLc = r2(rate * units * (fc ? ex : 1));
  it.taxLc = r2((it.netLc * tax) / 100);
  it.taxFc = fc ? r2((it.netFc * tax) / 100) : 0;
  it.grossLc = r2(it.netLc + it.taxLc);
  it.grossFc = r2(it.netFc + it.taxFc);
  return it;
}

export function roundTotal(v: number, mode: string) {
  switch (`${mode || "NONE"}`.toUpperCase()) {
    case "ROUND OFF":
      return Math.round(v);
    case "ROUND UP":
      return Math.ceil(v);
    case "ROUND DOWN":
      return Math.floor(v);
    case "HALF EVEN": {
      const f = Math.floor(v);
      const d = v - f;
      if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
      return Math.round(v);
    }
    default:
      return r2(v);
  }
}

/** Recalculates a bill (items + totals + words + TDS + GST split + foreign summary). Returns a new object. */
export function calcBill<T extends Record<string, any>>(src: T): T {
  const b: any = { ...src, items: (src.items || []).map((i: any) => calcItem(i)) };
  b.netAmount = r2(b.items.reduce((t: number, i: any) => t + i.netLc, 0));
  b.gstAmount = b.taxExemption ? 0 : r2(b.items.reduce((t: number, i: any) => t + i.taxLc, 0));
  b.totalAmount = roundTotal(b.netAmount + b.gstAmount, b.roundingMode);
  b.amountInWords = amountInWords(b.totalAmount);
  b.estimateTdsAmount = r2((b.netAmount * num(b.estimateTdsPer)) / 100);
  const fx: Record<string, number> = {};
  b.items
    .filter((i: any) => i.currency !== "INR")
    .forEach((i: any) => {
      fx[i.currency] = r2((fx[i.currency] || 0) + i.grossFc);
    });
  const list = Object.entries(fx).sort((a, z) => z[1] - a[1]);
  b.foreignCurr1 = list[0]?.[0] || "";
  b.foreignAmount1 = list[0]?.[1] ?? "";
  b.foreignCurr2 = list[1]?.[0] || "";
  b.foreignAmount2 = list[1]?.[1] ?? "";
  const intra = !!b.placeOfSupply && `${b.placeOfSupply}`.toUpperCase() === OWN_STATE;
  b.gstSplit = intra
    ? { cgst: r2(b.gstAmount / 2), sgst: r2(b.gstAmount - r2(b.gstAmount / 2)), igst: 0 }
    : { cgst: 0, sgst: 0, igst: b.gstAmount };
  return b;
}

/** 776539 → "RUPEES SEVEN LAKH SEVENTY SIX THOUSAND FIVE HUNDRED AND THIRTY NINE ONLY" */
export function amountInWords(value: any): string {
  const n = Math.round(Math.abs(num(value)) * 100);
  const rupees = Math.floor(n / 100);
  const paise = n % 100;
  if (!rupees && !paise) return "";
  const ones = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE",
    "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
  const tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
  const two = (x: number) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`);
  const three = (x: number, last: boolean) => {
    const h = Math.floor(x / 100);
    const r = x % 100;
    return [h ? `${ones[h]} HUNDRED` : "", r ? `${h && last ? "AND " : ""}${two(r)}` : ""].filter(Boolean).join(" ");
  };
  const words = (x: number): string => {
    if (!x) return "";
    const crore = Math.floor(x / 10000000);
    x %= 10000000;
    const lakh = Math.floor(x / 100000);
    x %= 100000;
    const thou = Math.floor(x / 1000);
    x %= 1000;
    return [crore ? `${words(crore)} CRORE` : "", lakh ? `${two(lakh)} LAKH` : "", thou ? `${two(thou)} THOUSAND` : "", x ? three(x, true) : ""]
      .filter(Boolean)
      .join(" ");
  };
  let out = `RUPEES ${words(rupees) || "ZERO"}`;
  if (paise) out += ` AND ${two(paise)} PAISE`;
  return `${out} ONLY`;
}

/** quotation.component.ts numberToWords() — used for version totals (+ " ONLY"). */
export function numberToWords(n: number): string {
  if (!n) return "ZERO";
  const a = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE",
    "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
  const b = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
  const two = (x: number): string => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : ""));
  const three = (x: number): string => {
    const h = Math.floor(x / 100);
    const r = x % 100;
    return (h ? a[h] + " HUNDRED" + (r ? " AND " : "") : "") + (r ? two(r) : "");
  };
  let out = "";
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thou = Math.floor(n / 1000);
  n %= 1000;
  if (crore) out += three(crore) + " CRORE ";
  if (lakh) out += three(lakh) + " LAKH ";
  if (thou) out += three(thou) + " THOUSAND ";
  if (n) out += three(n);
  return out.trim();
}
