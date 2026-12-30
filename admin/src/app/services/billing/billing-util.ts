// Bill maths shared by the Export Billing screen.
// Mirrors backend/app/controllers/expBill.controller.js (the server recalculates on save).

export const OWN_STATE = 'TAMIL NADU';

const num = (v: any) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
export const r2 = (n: any) => Math.round((num(n) + Number.EPSILON) * 100) / 100;

/** one line: LC = local (INR); FC = foreign currency (0 for INR lines) */
export function calcItem(it: any) {
  const units = num(it.noOfUnits) || 1, rate = num(it.ratePerUnit), ex = num(it.exchangeRate) || 1, tax = num(it.taxPct);
  const cur = `${it.currency || 'INR'}`.toUpperCase();
  const fc = cur !== 'INR';
  it.currency = cur;
  if (!fc) it.exchangeRate = 1;
  it.netFc = fc ? r2(rate * units) : 0;
  it.netLc = r2(rate * units * (fc ? ex : 1));
  it.taxLc = r2(it.netLc * tax / 100);
  it.taxFc = fc ? r2(it.netFc * tax / 100) : 0;
  it.grossLc = r2(it.netLc + it.taxLc);
  it.grossFc = r2(it.netFc + it.taxFc);
  return it;
}

export function roundTotal(v: number, mode: string) {
  switch (`${mode || 'NONE'}`.toUpperCase()) {
    case 'ROUND OFF':  return Math.round(v);
    case 'ROUND UP':   return Math.ceil(v);
    case 'ROUND DOWN': return Math.floor(v);
    case 'HALF EVEN': {
      const f = Math.floor(v), d = v - f;
      if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
      return Math.round(v);
    }
    default: return r2(v);
  }
}

/** first two digits of a GSTIN = state code ("33AAACL1234A1Z5" → "33"); '' when it isn't a GSTIN */
export function gstStateCode(gstin: any): string {
  const m = `${gstin || ''}`.trim().toUpperCase().match(/^(\d{2})[A-Z0-9]{13}$/);
  return m ? m[1] : '';
}
/**
 * Same state → CGST + SGST, different state → IGST.
 * Decided by the two GSTINs (bill from vs bill to); if one side has no GSTIN, by Place of Supply vs our state.
 */
export function isIntraState(b: any): boolean {
  const from = gstStateCode(b?.billFromGstin), to = gstStateCode(b?.billToGstin);
  if (from && to) return from === to;
  return !!b?.placeOfSupply && `${b.placeOfSupply}`.trim().toUpperCase() === OWN_STATE;
}

/** recalculates a bill in place (items + totals + words + TDS + GST split + foreign summary) */
export function calcBill(b: any) {
  (b.items || []).forEach(calcItem);
  b.netAmount = r2((b.items || []).reduce((t: number, i: any) => t + i.netLc, 0));
  b.gstAmount = b.taxExemption ? 0 : r2((b.items || []).reduce((t: number, i: any) => t + i.taxLc, 0));
  b.totalAmount = roundTotal(b.netAmount + b.gstAmount, b.roundingMode);
  b.amountInWords = amountInWords(b.totalAmount);
  b.estimateTdsAmount = r2(b.netAmount * num(b.estimateTdsPer) / 100);
  const fx: any = {};
  (b.items || []).filter((i: any) => i.currency !== 'INR').forEach((i: any) => fx[i.currency] = r2((fx[i.currency] || 0) + i.grossFc));
  const list = Object.entries(fx).sort((a: any, z: any) => z[1] - a[1]);
  b.foreignCurr1 = list[0]?.[0] || ''; b.foreignAmount1 = list[0]?.[1] ?? '';
  b.foreignCurr2 = list[1]?.[0] || ''; b.foreignAmount2 = list[1]?.[1] ?? '';
  const intra = isIntraState(b);
  b.gstSplit = intra ? { cgst: r2(b.gstAmount / 2), sgst: r2(b.gstAmount - r2(b.gstAmount / 2)), igst: 0 } : { cgst: 0, sgst: 0, igst: b.gstAmount };
  return b;
}

/** 776539 → "RUPEES SEVEN LAKH SEVENTY SIX THOUSAND FIVE HUNDRED AND THIRTY NINE ONLY" */
export function amountInWords(value: any): string {
  const n = Math.round(Math.abs(num(value)) * 100);
  const rupees = Math.floor(n / 100), paise = n % 100;
  if (!rupees && !paise) return '';
  const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE',
    'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
  const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  const two = (x: number) => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`;
  const three = (x: number, last: boolean) => {
    const h = Math.floor(x / 100), r = x % 100;
    return [h ? `${ones[h]} HUNDRED` : '', r ? `${h && last ? 'AND ' : ''}${two(r)}` : ''].filter(Boolean).join(' ');
  };
  const words = (x: number): string => {
    if (!x) return '';
    const crore = Math.floor(x / 10000000); x %= 10000000;
    const lakh = Math.floor(x / 100000); x %= 100000;
    const thou = Math.floor(x / 1000); x %= 1000;
    return [crore ? `${words(crore)} CRORE` : '', lakh ? `${two(lakh)} LAKH` : '',
      thou ? `${two(thou)} THOUSAND` : '', x ? three(x, true) : ''].filter(Boolean).join(' ');
  };
  let out = `RUPEES ${words(rupees) || 'ZERO'}`;
  if (paise) out += ` AND ${two(paise)} PAISE`;
  return `${out} ONLY`;
}

/** Indian financial year label: 2026-10-24 → "2627" */
export function fyOf(d?: any): string {
  const dt = d ? new Date(d) : new Date();
  const y = dt.getMonth() >= 3 ? dt.getFullYear() : dt.getFullYear() - 1;
  return `${String(y).slice(2)}${String(y + 1).slice(2)}`;
}
