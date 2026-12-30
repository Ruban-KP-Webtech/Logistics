// Export → Airway Bill
//   Every air export booking (EXP AIR / CROSS COUNTRY EXP AIR) with its airway bill: HAWB / MAWB, flight, cargo,
//   AWB-only details (rate class, rate/kg, declared values, handling info …). Edit, print the AWB (DRAFT watermark
//   until the status is ISSUED), print cargo labels, open the booking.
//   The AWB lives on the booking (Airway Bill tab), so changes here show there and the other way round.
//   Opened from a booking's "AWB Bill" button as /exp-airway-bill?booking=<id>.

import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';
import { AWB_STATUSES, AWB_TYPES, awbFreight, chargeableWeight, printAwb, printAwbLabels } from '../../../services/awb/awb-print';

declare var $: any;

@Component({
  selector: 'app-exp-airway-bill',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './exp-airway-bill.component.html',
  styleUrl: './exp-airway-bill.component.scss'
})
export class ExpAirwayBillComponent implements OnInit, OnDestroy {
  rows: any[] = [];
  isLoading = true;
  isSaving = false;
  filter: any = {};
  page = 1;
  pageSize = 25;
  private timer: any = null;

  awb: any = {};                 // the airway bill in the popup (a copy of the booking's fields)
  companies: any[] = [];
  companyName = 'LOGISTICS SHIPPING SERVICE PRIVATE LIMITED';

  statuses = AWB_STATUSES;
  awbTypes = AWB_TYPES;
  wtUnits = ['KGS', 'LBS', 'TON'];
  rateClasses = ['M', 'N', 'Q', 'C', 'R', 'S'];   // minimum, normal, quantity, commodity, reduction, surcharge
  packageTypes: string[] = [];

  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    this.reset();
    this.api.post('company/getCompanies', {}).subscribe({ next: (r: any) => this.companies = r?.data || [], error: () => {} });
    this.api.post('master/getMasters', {}).subscribe({ next: (r: any) => this.packageTypes = r?.data?.packageTypes || [], error: () => {} });
    this.load(true);
    // from a booking's "AWB Bill" button
    const id = Number(this.route.snapshot.queryParamMap.get('booking')) || 0;
    if (id) this.openById(id);
  }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  private reset() {
    this.filter = { hawbNo: '', mawbNo: '', bookingNo: '', shipper: '', consignee: '', flightNo: '', awbStatus: '', dateFrom: '', dateTo: '' };
  }

  load(now = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.isLoading = true;
      const body: any = {};
      Object.keys(this.filter).forEach(k => { const v = `${this.filter[k] ?? ''}`.trim(); if (v) body[k] = v; });
      this.api.post('expBooking/getAirwayBills', body).subscribe({
        next: (r: any) => { this.rows = r?.data || []; if (this.page > this.totalPages) this.page = 1; this.isLoading = false; },
        error: (e: any) => { this.rows = []; this.isLoading = false; this.api.exceptionHandling(e); },
      });
    }, now ? 0 : 350);
  }
  clear() { this.reset(); this.page = 1; this.load(true); }

  get totalPages() { return Math.max(1, Math.ceil(this.rows.length / this.pageSize)); }
  get shown() { return this.rows.slice((this.page - 1) * this.pageSize, this.page * this.pageSize); }
  go(p: number) { if (p >= 1 && p <= this.totalPages) this.page = p; }

  statusOf(r: any) { return r.awbStatus || 'DRAFT'; }
  chg(r: any) { return chargeableWeight(r); }
  freight(r: any) { return awbFreight(r); }
  /** "06-10-2026 00:00" text from a datetime-local value */
  dt(v: any) { return v ? `${v}`.replace('T', ' ').slice(0, 16) : ''; }

  // ── popup ──
  private openById(id: number) {
    this.api.post('expBooking/getAirwayBills', { id }).subscribe({
      next: (r: any) => {
        const row = (r?.data || [])[0];
        if (!row) { this.api.solidErrorMessage('That booking is not an air booking'); return; }
        this.open(row);
        this.router.navigate([], { queryParams: {}, replaceUrl: true });   // so a reload doesn't reopen it
      },
      error: (e: any) => this.api.exceptionHandling(e),
    });
  }

  open(r: any) {
    this.awb = JSON.parse(JSON.stringify(r));
    if (!this.awb.awbStatus) this.awb.awbStatus = 'DRAFT';
    if (!this.awb.wtUnit) this.awb.wtUnit = 'KGS';
    if (!this.awb.awbShipperAddress) this.awb.awbShipperAddress = this.addressOf(this.awb.shipper, this.awb.shipperBranch);
    if (!this.awb.awbConsigneeAddress) this.awb.awbConsigneeAddress = this.addressOf(this.awb.consignee, this.awb.consigneeBranch);
    $('#awbModal').modal('show');
  }
  close() { $('#awbModal').modal('hide'); }

  private addressOf(name: string, city: string): string {
    const c = this.companies.find(x => x.companyName === `${name || ''}`.trim().toUpperCase());
    const b = c?.branches?.find((x: any) => x.city === city) || c?.branches?.find((x: any) => x.isDefault) || c?.branches?.[0];
    return b?.address || '';
  }
  refillAddress(which: 'shipper' | 'consignee') {
    const a = this.addressOf(this.awb[which], this.awb[`${which}Branch`]);
    if (!a) { this.api.solidErrorMessage('No address for this company in Company Master'); return; }
    this.awb[which === 'shipper' ? 'awbShipperAddress' : 'awbConsigneeAddress'] = a;
  }

  private readonly FIELDS = [
    'awbStatus', 'awbType', 'hblNo', 'hblDate', 'mblNo', 'mblDate', 'coloaderAwbNo', 'coloaderAwbDate', 'tariffAmount',
    'flightNo', 'departureDate', 'flightArrival', 'airCargoCutOff',
    'noOfPackages', 'packageType', 'grossWt', 'wtUnit', 'volumeCbm', 'dimension', 'freightPaymentMode',
    'goodsDescription', 'marksAndNos', 'dgCargo',
    'awbShipperAddress', 'awbConsigneeAddress', 'awbHandlingInfo', 'awbRateClass', 'awbRatePerKg',
    'awbDeclaredCarriage', 'awbDeclaredCustoms', 'awbIssuedAt', 'awbRemarks',
  ];

  save(after?: () => void) {
    const a = this.awb;
    if (a.awbStatus === 'ISSUED' && (!`${a.hblNo || ''}`.trim() || !`${a.mblNo || ''}`.trim())) {
      this.api.solidErrorMessage('HAWB No and MAWB No are needed to issue the AWB'); return;
    }
    if (this.isSaving) return;
    this.isSaving = true;
    const body: any = { id: a.id };
    this.FIELDS.forEach(k => { if (a[k] !== undefined) body[k] = a[k]; });
    this.api.post('expBooking/updateAirwayBill', body).subscribe({
      next: (r: any) => {
        this.isSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save'); return; }
        this.awb = { ...this.awb, ...r.data };
        const i = this.rows.findIndex(x => x.id === a.id);
        if (i >= 0) this.rows[i] = r.data;
        if (after) after();
        else { this.api.successMessage(r.message || 'Saved'); this.close(); }
      },
      error: (e: any) => { this.isSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Could not save'); },
    });
  }

  // ── print ──
  print(r?: any) {
    const go = (b: any) => {
      const ok = printAwb(b, { companyName: this.companyName,
        shipperAddress: this.addressOf(b.shipper, b.shipperBranch), consigneeAddress: this.addressOf(b.consignee, b.consigneeBranch) });
      if (!ok) this.api.solidErrorMessage('Allow pop-ups to print');
      this.logPrint(b, 'AWB');
    };
    if (r) { go(r); return; }
    this.save(() => go(this.awb));          // popup: save first, then print what was saved
  }
  labels(r?: any) {
    const go = (b: any) => { if (!printAwbLabels(b)) this.api.solidErrorMessage('Allow pop-ups to print'); this.logPrint(b, 'AWB Labels'); };
    if (r) { go(r); return; }
    this.save(() => go(this.awb));
  }
  private logPrint(b: any, what: string) {
    this.api.post('log/view', { module: 'EXP_BOOKING', recordId: b.id, action: 'PRINT', note: what }).subscribe({ next: () => {}, error: () => {} });
  }

  openBooking(b: any) {
    this.close();
    this.router.navigate(['/exp-booking'], { queryParams: b.bookingNo ? { bookingNo: b.bookingNo } : {} });
  }

  // ── open-page tabs (services/page-tabs) ──
  onTabReturn(modalId: string | null) {
    this.load(true);
    if (modalId === 'awbModal' && this.awb?.id) this.openById(this.awb.id);
  }
  tabHint() { return this.awb?.hblNo || this.awb?.mblNo || this.awb?.bookingNo || ''; }

  exportExcel() {
    if (!this.rows.length) { this.api.solidErrorMessage('Nothing to export'); return; }
    const data = this.rows.map(r => ({
      'AWB Status': this.statusOf(r), 'HAWB No': r.hblNo || '', 'HAWB Date': r.hblDate || '', 'MAWB No': r.mblNo || '', 'MAWB Date': r.mblDate || '',
      'Booking No': r.bookingNo || '', Shipper: r.shipper || '', Consignee: r.consignee || '', 'Air Liner': r.liner || '',
      Flight: r.flightNo || '', Departure: this.dt(r.departureDate), Origin: r.originPort || '', Destination: r.destinationPort || '',
      Pieces: r.noOfPackages || '', 'Gross Wt': r.grossWt || '', Unit: r.wtUnit || '', 'Volume CBM': r.volumeCbm || '',
      'Chargeable Wt (KG)': this.chg(r) || '', 'AWB Type': r.awbType || '', 'Freight': (r.freightPaymentMode || '').toUpperCase(),
    }));
    const ws = XLSX.utils.json_to_sheet(data), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Airway Bills');
    XLSX.writeFile(wb, `airway-bills-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
}
