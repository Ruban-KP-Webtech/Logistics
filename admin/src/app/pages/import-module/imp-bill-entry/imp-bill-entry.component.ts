// Import → Bill of Entry
//   Every Bill of Entry across the import bookings (they are entered in Booking IMP → Bill Of Entry tab).
//   Search, export to Excel, and open the booking a BE belongs to.

import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';

@Component({
  selector: 'app-imp-bill-entry',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './imp-bill-entry.component.html',
  styleUrl: './imp-bill-entry.component.scss'
})
export class ImpBillEntryComponent implements OnInit, OnDestroy {
  rows: any[] = [];
  isLoading = true;
  filter: any = {};
  page = 1;
  pageSize = 25;
  private timer: any = null;

  clearanceTypes = ['BONDING', 'EX BOND', 'HOME CONSUMPTION', 'IN BOND SALES - EX BOND', 'SECTION-49'];
  shipmentTypes = [
    { value: 'IMP_SEA_FCL', label: 'IMP SEA FCL' }, { value: 'IMP_SEA_LCL', label: 'IMP SEA LCL' },
    { value: 'IMP_AIR', label: 'IMP AIR' }, { value: 'IMP_OTHERS', label: 'IMP OTHERS' },
    { value: 'IMP_BREAKBULK', label: 'IMP BREAK BULK' }, { value: 'IMP_EXBOND', label: 'IMP EXBOND' },
    { value: 'CROSSCOUNTRY_IMP_FCL', label: 'CROSS COUNTRY IMP FCL' }, { value: 'CROSSCOUNTRY_IMP_LCL', label: 'CROSS COUNTRY IMP LCL' },
    { value: 'CROSSCOUNTRY_IMP_AIR', label: 'CROSS COUNTRY IMP AIR' },
  ];

  constructor(private api: ApiService, private router: Router) {}

  ngOnInit(): void { this.reset(); this.load(true); }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  private reset() {
    this.filter = { beNo: '', bookingNo: '', igmNo: '', mblNo: '', hblNo: '', consignee: '', clearanceType: '', shipmentType: '', dateFrom: '', dateTo: '' };
  }

  load(now = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.isLoading = true;
      const body: any = {};
      Object.keys(this.filter).forEach(k => { const v = `${this.filter[k] ?? ''}`.trim(); if (v) body[k] = v; });
      this.api.post('impBooking/getBillOfEntries', body).subscribe({
        next: (r: any) => { this.rows = r?.data || []; this.page = 1; this.isLoading = false; },
        error: (e: any) => { this.rows = []; this.isLoading = false; this.api.exceptionHandling(e); },
      });
    }, now ? 0 : 350);
  }
  clear() { this.reset(); this.load(true); }

  get totalPages() { return Math.max(1, Math.ceil(this.rows.length / this.pageSize)); }
  get shown() { return this.rows.slice((this.page - 1) * this.pageSize, this.page * this.pageSize); }
  go(p: number) { if (p >= 1 && p <= this.totalPages) this.page = p; }
  shipLabel(v: string) { return this.shipmentTypes.find(s => s.value === v)?.label || v || ''; }

  /** open the booking this BE belongs to (Booking IMP, filtered to that booking) */
  openBooking(r: any) { this.router.navigate(['/imp-booking'], { queryParams: { bookingNo: r.bookingNo } }); }

  exportExcel() {
    if (!this.rows.length) { this.api.solidErrorMessage('Nothing to export'); return; }
    const data = this.rows.map(r => ({
      'BE No': r.beNo || '', 'BE Date': r.beDate || '', 'Booking No': r.bookingNo, 'Shipment Type': this.shipLabel(r.shipmentType),
      Consignee: r.consignee || '', Shipper: r.shipper || '', 'IGM No': r.igmNo || '', 'IGM Date': r.igmDate || '',
      'MBL No': r.mblNo || '', 'HBL No': r.hblNo || '', 'Clearance Type': r.clearanceType || '', RMS: r.rms || '',
      'CIF Value': r.cifValue || '', 'Ass Value': r.assValue || '', 'Duty Amount': r.dutyAmount || '', 'Duty Paid': r.dutyPaid || '',
      'Assessment Complete': r.assessmentComplete || '', 'Out Of Charge': r.outOfCharge || '', 'Clearance Staff': r.clearanceStaff || '',
      'Clearance Date': r.clearanceDate || '',
    }));
    const ws = XLSX.utils.json_to_sheet(data), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bill of Entry');
    XLSX.writeFile(wb, `bill-of-entry-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
}
