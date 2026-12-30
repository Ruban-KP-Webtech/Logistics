// Export → Contract
//   A contract holds a customer's agreed rates for a limited period (Valid From … Valid To).
//   Quotation → Version → "GET RATES FROM CONTRACT" copies the lines of a contract that is
//   valid on the version date.

import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';
import { UNIT_OPTIONS, hasUnit } from '../../../services/units/unit-options';
import { PortPickerComponent } from '../../../components/port-picker/port-picker.component';
import { CompanyPickerComponent } from '../../../components/company-picker/company-picker.component';

declare var $: any;

@Component({
  selector: 'app-exp-contract',
  standalone: true,
  imports: [CommonModule, FormsModule, CompanyPickerComponent, PortPickerComponent],
  templateUrl: './exp-contract.component.html',
  styleUrl: './exp-contract.component.scss'
})
export class ExpContractComponent implements OnInit {
  /** EXP = Export → Contract, IMP = Import → Contract IMP (route data.bookingModule); same contracts table */
  mod: 'EXP' | 'IMP' = 'EXP';
  get isImport() { return this.mod === 'IMP'; }
  rows: any[] = [];
  isLoading = true;
  isSaving = false;
  today = '';
  filter = { search: '', validity: '', shipmentType: '' };

  edit: any = {};
  deleting: any = null;

  companies: any[] = [];
  chargeTypes: any[] = [];

  shipmentTypes = ['EXP_SEA_FCL', 'EXP_SEA_LCL', 'EXP_AIR', 'EXP_OTHERS',
    'CROSSCOUNTRY_EXP_FCL', 'CROSSCOUNTRY_EXP_LCL', 'CROSSCOUNTRY_EXP_AIR'];
  categoryTypes = ['ORIGIN CHARGES', 'FREIGHT CHARGES', 'DESTINATION CHARGES', 'OTHER CHARGES'];
  units = UNIT_OPTIONS;
  hasUnit = hasUnit;
  currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  containerTypes = ['20 GP', '40 GP', '20 HC', '40 HC', '20 FR', '40 FR', '20 OT', '40 OT', '20 REF', '40 REF',
    '45 FT', '20 TK', '40 TK', 'FLEXI TANK', 'ISO TANK', '20 HD'];

  constructor(private api: ApiService, private route: ActivatedRoute) {}

  ngOnInit(): void {
    this.mod = this.route.snapshot.data['bookingModule'] === 'IMP' ? 'IMP' : 'EXP';
    if (this.isImport) this.shipmentTypes = ['IMP_SEA_FCL', 'IMP_SEA_LCL', 'IMP_AIR', 'IMP_OTHERS', 'IMP_BREAKBULK', 'IMP_EXBOND',
      'CROSSCOUNTRY_IMP_FCL', 'CROSSCOUNTRY_IMP_LCL', 'CROSSCOUNTRY_IMP_AIR'];
    this.api.post('company/getCompanies', {}).subscribe({ next: (r: any) => this.companies = r?.data || [], error: () => {} });
    // same charge type list as Export / Import Booking (so a booking line finds its contract rate by name)
    this.api.post('expChargeType/getChargeTypes', {}).subscribe({ next: (r: any) => this.chargeTypes = r?.data || [], error: () => {} });
    this.load();
  }

  load() {
    this.isLoading = true;
    this.api.post('expContract/getContracts', { ...this.filter, module: this.mod }).subscribe({
      next: (r: any) => { this.rows = r?.data || []; this.today = r?.today || ''; this.isLoading = false; },
      error: (e: any) => { this.isLoading = false; this.api.exceptionHandling(e); },
    });
  }
  clearFilters() { this.filter = { search: '', validity: '', shipmentType: '' }; this.load(); }

  /** every company in every dropdown — company type is only information */
  companiesOf(_type?: string) { return this.companies; }
  label(st: string) { return `${st || ''}`.split('_').join(' '); }

  /** "12 days left" / "starts in 5 days" / "expired 3 days ago" */
  daysNote(c: any): string {
    if (!this.today) return '';
    const d = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
    if (c.validity === 'ACTIVE') { const n = d(this.today, c.validTo); return n === 0 ? 'last day today' : `${n} day${n > 1 ? 's' : ''} left`; }
    if (c.validity === 'UPCOMING') { const n = d(this.today, c.validFrom); return `starts in ${n} day${n > 1 ? 's' : ''}`; }
    const n = d(c.validTo, this.today); return `expired ${n} day${n > 1 ? 's' : ''} ago`;
  }

  // ── add / edit ──
  private blankLine() {
    return { categoryType: '', chargeTypeId: '', chargeType: '', chargeDescription: '', unit: 'CONTAINER', containerType: '',
             currency: 'INR', buyingRate: 0, sellingRate: 0, gst: true, gstPer: 18, remarks: '' };
  }

  openNew() {
    const from = this.today || new Date().toISOString().slice(0, 10);
    const to = new Date(from); to.setMonth(to.getMonth() + 3); to.setDate(to.getDate() - 1);
    this.edit = { contractName: '', company: '', shipmentType: this.shipmentTypes[0], originPort: '', destinationPort: '', liner: '',
                  validFrom: from, validTo: to.toISOString().slice(0, 10), remarks: '', lines: [this.blankLine()] };
    $('#contractModal').modal('show');
  }

  openEdit(c: any, copy = false) {
    this.edit = JSON.parse(JSON.stringify(c));
    this.edit.lines = (this.edit.lines || []).map((l: any) => ({ ...this.blankLine(), ...l }));
    if (copy) {   // renew: same rates, new period starting the day after this one ends
      delete this.edit.id; delete this.edit.contractNo;
      const from = new Date(c.validTo); from.setDate(from.getDate() + 1);
      const to = new Date(from); to.setMonth(to.getMonth() + 3); to.setDate(to.getDate() - 1);
      this.edit.validFrom = from.toISOString().slice(0, 10);
      this.edit.validTo = to.toISOString().slice(0, 10);
    }
    $('#contractModal').modal('show');
  }
  close() { $('#contractModal').modal('hide'); }

  setPeriod(months: number) {
    if (!this.edit.validFrom) return;
    const to = new Date(this.edit.validFrom); to.setMonth(to.getMonth() + months); to.setDate(to.getDate() - 1);
    this.edit.validTo = to.toISOString().slice(0, 10);
  }
  get periodDays(): number {
    if (!this.edit.validFrom || !this.edit.validTo) return 0;
    return Math.round((new Date(this.edit.validTo).getTime() - new Date(this.edit.validFrom).getTime()) / 86400000) + 1;
  }

  addLine() { this.edit.lines.push(this.blankLine()); }
  copyLine(i: number) { this.edit.lines.splice(i + 1, 0, { ...this.edit.lines[i] }); }
  removeLine(i: number) { this.edit.lines.splice(i, 1); }
  /** keeps an older charge name (not in the booking charge type list) visible in the dropdown */
  isKnownChargeType(name: string) { return this.chargeTypes.some(t => t.chargeName === name); }

  onChargeTypeName(l: any, name: string) {
    l.chargeType = name;
    const ct = this.chargeTypes.find(t => t.chargeName === name);
    l.chargeTypeId = ct?.id || '';
    if (ct) this.onChargeType(l);
  }

  onChargeType(l: any) {
    const ct = this.chargeTypes.find(t => `${t.id}` === `${l.chargeTypeId}`);
    if (!ct) return;
    l.chargeType = ct.chargeName;
    if (!l.chargeDescription) l.chargeDescription = ct.chargeDescription || ct.chargeName;
    if (ct.currency) l.currency = ct.currency;
    if (ct.defaultRate && !+l.sellingRate) l.sellingRate = +ct.defaultRate;
    l.gst = !!ct.gstApplicable;
    l.gstPer = ct.gstApplicable ? (+ct.gstPercent || 18) : 0;
  }
  // ── "+" next to Charge Type: quick add to the booking charge type master (Export → Charge Type) ──
  ctLine: any = null;
  ctNew: any = {};
  ctSaving = false;
  openAddChargeType(l: any) {
    this.ctLine = l;
    this.ctNew = { chargeName: `${l.chargeType || ''}`.toUpperCase(), defaultRate: '', currency: l.currency || 'INR',
                   gstApplicable: true, gstPercent: '18', payableBy: 'S' };
    $('#ctQuickModal').modal('show');
  }
  closeAddChargeType() { $('#ctQuickModal').modal('hide'); this.ctLine = null; }
  saveAddChargeType() {
    const n = this.ctNew, name = `${n.chargeName || ''}`.trim().toUpperCase();
    if (!name) { this.api.solidErrorMessage('Charge Name is required'); return; }
    if (this.chargeTypes.some(t => `${t.chargeName}`.toUpperCase() === name)) { this.api.solidErrorMessage('Charge type already exists'); return; }
    if (this.ctSaving) return;
    this.ctSaving = true;
    const st = this.edit.shipmentType ? [this.edit.shipmentType] : [...this.shipmentTypes];
    this.api.post('expChargeType/create', {
      mode: 'DIRECT INCOMES', chargeName: name, chargeDescription: name, chargeCode: name, accountingName: name,
      applicableTo: 'ALL', defaultRate: n.defaultRate, currency: n.currency, isActive: 'ACTIVE',
      gstApplicable: !!n.gstApplicable, gstPercent: n.gstApplicable ? n.gstPercent : '', shipmentTypes: st,
      payableBy: n.payableBy, serviceAccountingCode: '996719', serviceTaxCategory: 'C&F',
    }).subscribe({
      next: (r: any) => {
        this.ctSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Failed to add charge type'); return; }
        this.chargeTypes = [...this.chargeTypes, r.data].sort((a, b) => `${a.chargeName}`.localeCompare(`${b.chargeName}`));
        if (this.ctLine) this.onChargeTypeName(this.ctLine, r.data.chargeName);
        this.api.successMessage(r.message || 'Charge type added');
        this.closeAddChargeType();
      },
      error: (e: any) => { this.ctSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Failed to add charge type'); },
    });
  }

  margin(l: any) { return (+l.sellingRate || 0) - (+l.buyingRate || 0); }

  save() {
    const e = this.edit;
    if (!e.validFrom || !e.validTo) { this.api.solidErrorMessage('Valid From and Valid To are required'); return; }
    if (e.validTo < e.validFrom) { this.api.solidErrorMessage('Valid To must be on or after Valid From'); return; }
    const lines = (e.lines || []).filter((l: any) => l.chargeType || l.chargeDescription);
    if (!lines.length) { this.api.solidErrorMessage('Add at least one rate line'); return; }
    const bad = lines.findIndex((l: any) => !l.chargeType);
    if (bad >= 0) { this.api.solidErrorMessage(`Line ${bad + 1}: select a Charge Type`); return; }
    if (this.isSaving) return;
    this.isSaving = true;
    this.api.post(e.id ? 'expContract/update' : 'expContract/create', { ...e, lines }).subscribe({
      next: (r: any) => {
        this.isSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save'); return; }
        this.api.successMessage(r.message);
        this.close(); this.load();
      },
      error: (err: any) => { this.isSaving = false; this.api.solidErrorMessage(err?.error?.message || 'Could not save'); },
    });
  }

  // ── delete ──
  askDelete(c: any) { this.deleting = c; $('#contractDeleteModal').modal('show'); }
  closeDelete() { $('#contractDeleteModal').modal('hide'); this.deleting = null; }
  confirmDelete() {
    if (!this.deleting) return;
    this.api.post('expContract/delete', { id: this.deleting.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not delete'); return; }
        this.api.successMessage(r.message); this.closeDelete(); this.load();
      },
      error: (err: any) => this.api.solidErrorMessage(err?.error?.message || 'Could not delete'),
    });
  }

  exportExcel() {
    if (!this.rows.length) { this.api.solidErrorMessage('Nothing to export'); return; }
    const out: any[] = [];
    this.rows.forEach(c => (c.lines || []).forEach((l: any) => out.push({
      'Contract No': c.contractNo, 'Contract Name': c.contractName || '', Customer: c.company || 'ANY',
      'Shipment Type': this.label(c.shipmentType), Origin: c.originPort || 'ANY', Destination: c.destinationPort || 'ANY',
      'Valid From': c.validFrom, 'Valid To': c.validTo, Validity: c.validity,
      Category: l.categoryType, 'Charge Type': l.chargeType, Description: l.chargeDescription, Unit: l.unit,
      'Container Type': l.containerType, Currency: l.currency, 'Buying Rate': l.buyingRate, 'Selling Rate': l.sellingRate,
      'GST %': l.gst ? l.gstPer : 0,
    })));
    const ws = XLSX.utils.json_to_sheet(out), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Contracts');
    XLSX.writeFile(wb, `${this.isImport ? 'import' : 'export'}-contracts-${this.today || new Date().toISOString().slice(0, 10)}.xlsx`);
  }
}
