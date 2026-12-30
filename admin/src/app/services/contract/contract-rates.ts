// contract-rates.ts — contract (Export → Contract / Import → Contract IMP) rates for rate lines.
//
//   Quotation version items and export / import booking charges call `find(...)` when a charge type is picked.
//   If the company has a contract valid on that date for the route, the contracted rate is filled in and the
//   line is tagged with the contract number (see `markLine`), so the grid can show it as a contract / discounted rate.
//
//   Backend: POST expContract/ratesFor { company, shipmentType, originPort, destinationPort, date }

import { firstValueFrom } from 'rxjs';

export interface ContractRate {
  contractId: number; contractNo: string; contractName: string; company: string; specific: boolean;
  validFrom: string; validTo: string;
  chargeTypeId: number | null; chargeType: string; chargeDescription: string; categoryType: string;
  unit: string; containerType: string; currency: string;
  buyingRate: number; sellingRate: number; gst: boolean; gstPer: number; remarks: string;
}

export interface ContractQuery {
  company: string; shipmentType?: string; originPort?: string; destinationPort?: string; date?: string;
}

const U = (v: any) => `${v ?? ''}`.replace(/\s+/g, ' ').trim().toUpperCase();   // 'Ocean  freight' = 'OCEAN FREIGHT'

export class ContractRates {
  private cache = new Map<string, Promise<ContractRate[]>>();

  constructor(private api: { post: (url: string, body: any) => any }) {}

  /** forget what was read (e.g. when another booking is opened) */
  clear() { this.cache.clear(); }

  /** all contract lines for this company / route / date (read once, then cached) */
  lines(q: ContractQuery): Promise<ContractRate[]> {
    const body = {
      company: U(q.company), shipmentType: U(q.shipmentType), originPort: U(q.originPort),
      destinationPort: U(q.destinationPort), date: `${q.date || ''}`.slice(0, 10),
    };
    const key = JSON.stringify(body);
    if (!this.cache.has(key)) {
      const p = firstValueFrom(this.api.post('expContract/ratesFor', body))
        .then((r: any) => (r?.status === 1 && Array.isArray(r.data)) ? r.data as ContractRate[] : [])
        .catch(() => { this.cache.delete(key); return [] as ContractRate[]; });
      this.cache.set(key, p);
    }
    return this.cache.get(key)!;
  }

  /** the best contract line for a charge type: the company's own contract first, then the container type */
  async find(q: ContractQuery, chargeType: string, containerType = ''): Promise<ContractRate | null> {
    if (!U(chargeType)) return null;
    const all = (await this.lines(q)).filter(l => U(l.chargeType) === U(chargeType));
    if (!all.length) return null;
    const ct = U(containerType);
    const rank = (l: ContractRate) =>
      (l.specific ? 0 : 10) + (ct && U(l.containerType) === ct ? 0 : !l.containerType ? 1 : 2);
    return [...all].sort((a, b) => rank(a) - rank(b))[0];
  }
}

/** contract fields kept on a rate line (saved with it) */
export const CONTRACT_KEYS = ['contractId', 'contractNo', 'contractCompany', 'contractValidTo', 'contractRate', 'stdRate'];

/** tags a rate line with the contract it came from */
export function markLine(row: any, l: ContractRate, contractRate: number, stdRate: number) {
  row.contractId = l.contractId;
  row.contractNo = l.contractNo;
  row.contractCompany = l.company || 'ANY CUSTOMER';
  row.contractValidTo = l.validTo;
  row.contractRate = contractRate;
  row.stdRate = stdRate > 0 ? stdRate : '';
}

/** removes the contract tag (company changed and no contract applies any more) */
export function unmarkLine(row: any) { CONTRACT_KEYS.forEach(k => delete row[k]); }

/** "Contract EXP-CON-00001 · std 5,000 → 4,500 (10% off)" */
export function contractNote(row: any): string {
  if (!row?.contractNo) return '';
  const std = +row.stdRate || 0, rate = +row.contractRate || 0;
  const n = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  let s = `Contract ${row.contractNo} (${row.contractCompany || ''}, valid till ${`${row.contractValidTo || ''}`.slice(0, 10)})`;
  if (std > 0 && rate > 0 && rate < std) s += ` · standard ${n(std)} → ${n(rate)} (${Math.round(((std - rate) / std) * 100)}% off)`;
  return s;
}

/** % below the standard rate (0 when not discounted) */
export function discountPct(row: any): number {
  const std = +row?.stdRate || 0, rate = +row?.contractRate || 0;
  return std > 0 && rate > 0 && rate < std ? Math.round(((std - rate) / std) * 100) : 0;
}
