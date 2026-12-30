import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api/api.service';

declare var $: any;

/** keys stored on the company → labels shown on screen */
export const COMPANY_TYPES: { key: string; label: string }[] = [
  { key: 'SHIPPER',        label: 'Shipper' },
  { key: 'CONSIGNEE',      label: 'Consignee' },
  { key: 'FORWARDER',      label: 'Forwarder' },
  { key: 'CHA',            label: 'Custom House Agent' },
  { key: 'TRANSPORTER',    label: 'Transporter' },
  { key: 'LINER',          label: 'Liner' },
  { key: 'COLOADER',       label: 'Coloader' },
  { key: 'NOTIFY_PARTY',   label: 'Notify Party' },
  { key: 'OVERSEAS_AGENT', label: 'Overseas Agent' },
  { key: 'CFS',            label: 'Container Freight Station' },
];

/**
 * Add / edit company popup — used by the Company Master page and by the "+"
 * buttons in bookings. Call open() / openNew(type); listen to (saved).
 */
@Component({
  selector: 'app-company-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './company-form.component.html',
  styleUrl: './company-form.component.scss'
})
export class CompanyFormComponent {
  @Output() saved = new EventEmitter<any>();

  types = COMPANY_TYPES;
  co: any = this.blank();
  isSaving = false;
  error = '';

  constructor(private api: ApiService) {}


  private lastAutoCode = '';


  private blank(type?: string) {
    return {
      id: null, companyName: '', companyCode: '', companyTypes: type ? [type] : [] as string[], companyCategory: 'DOMESTIC',
      panNo: '', website: '', remarks: '', isActive: true,
      branches: [this.blankBranch(true)],
    };
  }
  private blankBranch(isDefault = false) {
    return { id: null, city: '', state: '', country: this.co?.companyCategory === 'OVERSEAS' ? '' : 'INDIA', pincode: '', address: '', gstin: '', vatNo: '',
             contactPerson: '', phone: '', email: '', isDefault };
  }

  /** new company; `type` pre-ticks the company type (e.g. 'SHIPPER' from the booking "+") */
openNew(type?: string, name?: string) {
  this.co = this.blank(type);
  this.lastAutoCode = '';
  if (name) { this.co.companyName = `${name}`.toUpperCase(); this.onNameChange(this.co.companyName); }
  this.show();
}

  /** edit an existing company (object from company/getCompanies) */
  open(company: any) {
      this.lastAutoCode = '';

    this.co = {
      ...company,
      companyTypes: [...(company.companyTypes || [])],
      companyCategory: company.companyCategory || 'DOMESTIC',
      branches: (company.branches?.length ? company.branches : [this.blankBranch(true)]).map((b: any) => ({ ...b })),
    };
    this.show();
  }


  /** first 2 + last 2 letters/digits of the name, e.g. SOUTHERN SPICE EXPORTS PVT LTD → SOTD */
private makeCode(name: string): string {
  const s = `${name || ''}`.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length <= 4 ? s : s.slice(0, 2) + s.slice(-2);
}

onNameChange(name: string) {
  const cur = `${this.co.companyCode || ''}`;
  if (cur && cur !== this.lastAutoCode) return;     // user typed their own code, leave it
  this.lastAutoCode = this.makeCode(name);
  this.co.companyCode = this.lastAutoCode;
}

  private show() {
    this.error = '';
    $('#companyFormModal').modal('show');
  }
  close() { $('#companyFormModal').modal('hide'); }

  hasType(k: string) { return this.co.companyTypes.includes(k); }
  toggleType(k: string) {
    const i = this.co.companyTypes.indexOf(k);
    i >= 0 ? this.co.companyTypes.splice(i, 1) : this.co.companyTypes.push(k);
  }

  get isOverseas() { return this.co.companyCategory === 'OVERSEAS'; }

  /** Domestic ⇄ Overseas: switch the tax number column; INDIA as country only makes sense for domestic */
  setCategory(cat: 'DOMESTIC' | 'OVERSEAS') {
    this.co.companyCategory = cat;
    this.co.branches.forEach((b: any) => {
      const c = `${b.country || ''}`.trim().toUpperCase();
      if (cat === 'OVERSEAS' && c === 'INDIA') b.country = '';
      if (cat === 'DOMESTIC' && !c) b.country = 'INDIA';
    });
  }

  addBranch() { this.co.branches.push(this.blankBranch(!this.co.branches.length)); }
  removeBranch(i: number) {
    const wasDefault = this.co.branches[i].isDefault;
    this.co.branches.splice(i, 1);
    if (wasDefault && this.co.branches.length) this.co.branches[0].isDefault = true;
  }
  setDefault(i: number) { this.co.branches.forEach((b: any, x: number) => b.isDefault = x === i); }

  /** GSTIN: first 2 digits = state code, chars 3-12 = PAN → fill PAN when empty */
  onGstin(b: any) {
    b.gstin = `${b.gstin || ''}`.toUpperCase().replace(/\s/g, '');
    if (b.gstin.length === 15 && !this.co.panNo) this.co.panNo = b.gstin.slice(2, 12);
  }

  private validate(): string {
    const c = this.co;
    if (!`${c.companyName || ''}`.trim()) return 'Company Name is required';
    if (!c.companyTypes.length) return 'Tick at least one Company Type';
    if (!c.branches.length) return 'Add at least one branch (city)';
    const seen = new Set<string>();
    for (const [i, b] of c.branches.entries()) {
      const city = `${b.city || ''}`.trim().toUpperCase();
      if (!city) return `Branch ${i + 1}: City is required`;
      if (seen.has(city)) return `City '${city}' is added twice — one branch per city`;
      seen.add(city);
      if (this.isOverseas && `${b.country || ''}`.trim().toUpperCase() === 'INDIA') return `${city}: an overseas company's branch can't be in INDIA — choose Domestic`;
      if (!this.isOverseas && b.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(b.gstin)) return `${city}: GSTIN is not valid (15 characters, e.g. 33ABCDE1234F1Z5)`;
      if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) return `${city}: email is not valid`;
    }
    return '';
  }

  save() {
    this.error = this.validate();
    if (this.error) return;
    if (this.isSaving) return;
    this.isSaving = true;
    const url = this.co.id ? 'company/update' : 'company/create';
    this.api.post(url, this.co).subscribe({
      next: (res: any) => {
        this.isSaving = false;
        if (res?.status !== 1) { this.error = res?.message || 'Could not save'; return; }
        this.api.successMessage(res.message || 'Company saved');
        this.close();
        this.saved.emit(res.data);
      },
      error: (err: any) => { this.isSaving = false; this.error = err?.error?.message || 'Could not save'; }
    });
  }
}
