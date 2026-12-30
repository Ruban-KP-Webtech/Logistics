import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormGroup, FormControl, ReactiveFormsModule, FormsModule } from '@angular/forms';
 
import { ApiService } from '../../../services/api/api.service';
import { PortPickerComponent } from '../../../components/port-picker/port-picker.component';
 
declare var $: any;

@Component({
  selector: 'app-buy-rate-master',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, PortPickerComponent],
  templateUrl: './buy-rate-master.component.html',
  styleUrl: './buy-rate-master.component.scss'
})
export class BuyRateMasterComponent {
   private searchTimer: any = null;
   private delay = 400;
 
  rate: FormGroup = new FormGroup({});
  rates: any[] = [];
  config: any = {};
  charges: any[] = [];
 
  deleteId: any = null;
  selectedIds: Set<number> = new Set<number>();
  deleteIds: number[] = [];
 
  isLoading = true;
  isSaving = false;
 
  companyTypes = ['CARRIER', 'AGENT', 'COLOADER', 'TRANSPORTER'];
  // same container types as Enquiry / Quotation / Booking, plus LCL and AIR for those rates
  containerTypes = ['20 GP', '40 GP', '20 HC', '40 HC', '20 FR', '40 FR', '20 OT', '40 OT', '20 REF', '40 REF', '45 FT', '20 TK', '40 TK', 'FLEXI TANK', 'ISO TANK', '20 HD', 'LCL', 'AIR'];
  currencies = ['USD', 'INR', 'EUR', 'GBP', 'AED'];
  chargeBasis = ['Per Container', 'Per KG', 'Per CBM', 'Per Shipment', 'Per BL', 'Flat'];
 
  // from master dropdowns
  cargoTypes: string[] = [];
  shipmentTypes: string[] = [];
 
  constructor(private api: ApiService) {}
 
  ngOnInit(): void {
    this.config = {
      limit: 10, currentPage: 1, totalItems: 0,
      companyType: '', companyName: '', portOfLoading: '', portOfDestination: '',
      dateFrom: '', dateTo: '', status: 'null'
    };
    this.initForm();
    this.loadMasters();
    this.loadRates(true);
  }
 
  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }
 
  loadMasters() {
    this.api.post('master/getMasters', {}).subscribe({
      next: (res: any) => {
        const d = res?.data || {};
        this.cargoTypes    = d.cargoTypes    || [];
        this.shipmentTypes = d.shipmentTypes || [];
      },
      error: () => {}
    });
  }
 
  initForm() {
    this.rate = new FormGroup({
      id: new FormControl(''),
      companyType: new FormControl(''),
      companyName: new FormControl(''),
      portOfLoading: new FormControl(''),
      portOfDestination: new FormControl(''),
      shipmentType: new FormControl(''),
      cargoType: new FormControl(''),
      containerType: new FormControl(''),
      validFrom: new FormControl(''),
      validTo: new FormControl(''),
      currency: new FormControl('USD'),
      totalAmount: new FormControl(''),
      remarks: new FormControl(''),
      status: new FormControl(1),
    });
  }
 
  // ===================== LIST =====================
 
  loadRates(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      const offset = (+this.config.currentPage - 1) * limit;
 
      const payload: any = { limit, offset };
      if (this.config.companyType)              payload.companyType       = this.config.companyType;
      if (this.config.companyName?.trim())      payload.companyName       = this.config.companyName.trim();
      if (this.config.portOfLoading?.trim())    payload.portOfLoading     = this.config.portOfLoading.trim();
      if (this.config.portOfDestination?.trim()) payload.portOfDestination = this.config.portOfDestination.trim();
      if (this.config.dateFrom)                 payload.dateFrom          = this.config.dateFrom;
      if (this.config.dateTo)                   payload.dateTo            = this.config.dateTo;
      if (this.config.status !== 'null' && this.config.status !== null && this.config.status !== undefined) {
        payload.status = Number(this.config.status);
      }
 
      this.api.post('buyrate/getBuyRates', payload).subscribe({
        next: (res: any) => {
          this.rates = (res?.data || []).filter((x: any) => x.status == 0 || x.status == 1);
          this.config.totalItems = res?.count ?? 0;
          this.isLoading = false;
        },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, this.delay);
  }
 
  clearFilters() {
    this.config = {
      ...this.config,
      companyType: '', companyName: '', portOfLoading: '', portOfDestination: '',
      dateFrom: '', dateTo: '', status: 'null', currentPage: 1
    };
    this.loadRates(true);
  }
 
  // ===================== CREATE / EDIT =====================
 
  openRate() {
    this.rate.reset();
    this.rate.patchValue({ status: 1, currency: 'USD' });
    this.charges = [];
    $('#rateModal').modal('show');
  }
 
  editRate(data: any) {
    this.rate.patchValue({ ...data });
    this.charges = Array.isArray(data.charges) ? [...data.charges] : [];
    $('#rateModal').modal('show');
  }
 
  closeRate() {
    $('#rateModal').modal('hide');
    this.rate.reset();
    this.charges = [];
  }
 
  addCharge() {
    this.charges.push({ chargeHead: '', basis: '', amount: '', remarks: '' });
  }
  removeCharge(i: number) { this.charges.splice(i, 1); }
 
  get chargeTotal(): number {
    return this.charges.reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
  }
 
  upsertRate() {
    if (!this.rate.value.companyName?.trim()) { this.api.solidErrorMessage('Company Name is required'); return; }
    this.isSaving = true;
    const isUpdate = !!this.rate.value.id;
    const url = isUpdate ? 'buyrate/update' : 'buyrate/create';
 
    const payload = { ...this.rate.getRawValue(), charges: this.charges, totalAmount: String(this.chargeTotal) };
 
    this.api.post(url, payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
        $('#rateModal').modal('hide');
        this.loadRates(false);
      },
      error: (err: any) => {
        this.isSaving = false;
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || 'Something went wrong');
      }
    });
  }
 
  // ===================== PAGINATION =====================
 
  getTotalPages(): number { return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10)); }
  getPages(): number[] { return Array.from({ length: this.getTotalPages() }, (_, i) => i + 1); }
  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page; this.loadRates(true);
  }
 
  // ===================== DELETE =====================
 
  deleteRate(id: any) { this.deleteId = id; $('#modaldemo1').modal('show'); }
  cancelDelete() { $('#modaldemo1').modal('hide'); this.deleteId = null; }
  confirmDelete() {
    if (!this.deleteId) return;
    this.api.post('buyrate/update', { id: this.deleteId, status: 2 }).subscribe({
      next: () => {
        $('#modaldemo1').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.deleteId = null; this.loadRates(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }
 
  // ===================== SELECTION / BULK DELETE =====================
 
  toggleOne(id: number, ev: any) { ev?.target?.checked ? this.selectedIds.add(Number(id)) : this.selectedIds.delete(Number(id)); }
  toggleAll(ev: any) { if (!ev?.target?.checked) { this.selectedIds.clear(); return; } this.rates.forEach((x: any) => this.selectedIds.add(Number(x.id))); }
  isAllSelected(): boolean { if (!this.rates?.length) return false; return this.rates.every((x: any) => this.selectedIds.has(Number(x.id))); }
  openDeleteSelected() { if (!this.selectedIds.size) return; this.deleteIds = Array.from(this.selectedIds); $('#bulkDeleteModal').modal('show'); }
  cancelBulkDelete() { $('#bulkDeleteModal').modal('hide'); this.deleteIds = []; }
  confirmBulkDelete() {
    if (!this.deleteIds.length) return;
    this.api.post('buyrate/bulkUpdate', { ids: this.deleteIds, status: 2 }).subscribe({
      next: () => {
        $('#bulkDeleteModal').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.selectedIds.clear(); this.deleteIds = []; this.loadRates(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }
 
}
