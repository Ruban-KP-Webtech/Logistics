// Export → Bill of Lading
//   Listing + BL Details popup (BL MAIN / CONTAINER / BL DESCRIPTION / HISTORY).
//   A BL is made from its booking (booking popup → "Bill Of Lading"); one BL per booking.

import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';
import { PortPickerComponent } from '../../../components/port-picker/port-picker.component';
import { CompanyPickerComponent } from '../../../components/company-picker/company-picker.component';

declare var $: any;

type PartyKey = 'shipper' | 'consignee' | 'forwarder' | 'overseasAgent' | 'notify1' | 'notify2';

@Component({
  selector: 'app-exp-bill-landing',
  standalone: true,
  imports: [CommonModule, FormsModule, CompanyPickerComponent, PortPickerComponent],
  templateUrl: './exp-bill-landing.component.html',
  styleUrl: './exp-bill-landing.component.scss'
})
export class ExpBillLandingComponent implements OnInit, OnDestroy {

  // ── options ──
  statuses = [{ key: 'DRAFT_BL', label: 'Draft' }, { key: 'CONFIRMED_BL', label: 'Confirmed' }];
  blTypes = ['HOUSE', 'MASTER'];
  shipmentTypes = [
    { value: 'EXP_SEA_FCL', label: 'EXP SEA FCL' }, { value: 'EXP_SEA_LCL', label: 'EXP SEA LCL' },
    { value: 'EXP_OTHERS', label: 'EXP OTHERS' }, { value: 'CROSSCOUNTRY_EXP_FCL', label: 'CROSS COUNTRY EXP FCL' },
    { value: 'CROSSCOUNTRY_EXP_LCL', label: 'CROSS COUNTRY EXP LCL' },
  ];
  orderFields = [
    { key: 'id', label: 'Created' }, { key: 'blNo', label: 'BL No' }, { key: 'dateOfIssue', label: 'Date of Issue' },
    { key: 'bookingNo', label: 'Booking No' }, { key: 'shipper', label: 'Shipper' },
  ];
  packageTypes = ['PACKAGES', 'PALLETS', 'CARTONS', 'BOXES', 'BAGS', 'CRATES', 'CASES', 'DRUMS', 'BUNDLES', 'ROLLS', 'PIECES', 'BALES', 'COILS'];
  currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  freightPayableAt = ['ORIGIN', 'DESTINATION'];
  // BL Format decides what PREVIEW prints (see printMode)
  blFormats = [
    { value: 'EXPRESS', label: 'EXPRESS_Format' },
    { value: 'DRAFT', label: 'DRAFT_BL' },
    { value: 'ORIGINAL', label: 'ORIGINAL' },
    { value: 'MBL_EXP', label: 'MBL EXP' },
    { value: 'MBL_ORG', label: 'MBL ORG' },
    { value: 'AMS_CHECKLIST', label: 'AMS_CHECKLIST' },
    { value: 'ACI_FILLING', label: 'ACI_FILLING' },
  ];
  releaseTypes = ['ORIGINAL RELEASE', 'TELEX RELEASE', 'SEAWAY BILL', 'EXPRESS RELEASE'];
  sealClauses = [
    'ALL LOCAL CHARGES AT FINAL PLACE OF DELIVERY ARE FOR CONSIGNEE ACCOUNT',
    'FREIGHT AS ARRANGED SHIPPER LOAD / STOW AND COUNT',
    'SHIPPER LOAD STOW AND COUNT',
    'SAID TO CONTAIN',
    'FREIGHT PREPAID',
    'FREIGHT COLLECT',
    'CARRIER NOT RESPONSIBLE FOR SHORTAGE / DAMAGE',
  ];
  readonly TEXT_LIMIT = 4000;
  readonly OWN = { name: 'LOGISTICS SHIPPING SERVICE PRIVATE LIMITED',
    address: 'NO 12, HARBOUR VIEW ROAD, AMBATTUR INDUSTRIAL ESTATE,\nCHENNAI 600058, TAMIL NADU, INDIA' };

  // ── list ──
  config: any = {};
  bls: any[] = [];
  isLoading = true;
  globalFilter = '';
  statusOpen = false;
  private timer: any = null;

  // ── detail ──
  bl: any = null;
  isSaving = false;
  tab: 'MAIN' | 'CONTAINER' | 'DESCRIPTION' | 'HISTORY' = 'MAIN';
  history: any[] = [];
  companies: any[] = [];
  vessels: any[] = [];
  revertReason = '';
  annexureDraft = '';
  readonly partyBoxes: { key: PartyKey; label: string; type: string }[] = [
    { key: 'shipper', label: 'SHIPPER', type: 'SHIPPER' },
    { key: 'consignee', label: 'CONSIGNEE', type: 'CONSIGNEE' },
    { key: 'forwarder', label: 'FORWARDER', type: 'FORWARDER' },
    { key: 'overseasAgent', label: 'OVER SEAS AGENT', type: 'OVERSEAS AGENT' },
  ];

  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    this.resetConfig();
    const q = this.route.snapshot.queryParamMap;
    if (q.get('bookingNo')) this.config.bookingNo = q.get('bookingNo');
    this.api.post('company/getCompanies', {}).subscribe({ next: (r: any) => this.companies = r?.data || [], error: () => {} });
    this.api.post('vessel/getVessels', {}).subscribe({ next: (r: any) => this.vessels = r?.data || [], error: () => {} });
    this.load(true);
    const openId = q.get('bl');
    if (openId) this.openBl({ id: +openId });
  }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  // ── open-page tabs (services/page-tabs) ──
  /** back on this page from another tab: refresh the list, and reopen the BL that was open — fresh from the server */
  onTabReturn(modalId: string | null) {
    this.load(true);
    if (modalId === 'blModal' && this.bl?.id) this.openBl({ id: this.bl.id });
  }
  /** small text on this page's tab while a BL is waiting to reopen */
  tabHint() { return this.bl?.blNo || this.bl?.bookingNo || ''; }

  private resetConfig() {
    this.config = {
      blNo: '', bookingNo: '', bookingRef: '', shipper: '', consignee: '', containerNos: '', vessel: '',
      blStatus: [] as string[], blType: '', shipmentType: '', issueFrom: '', issueTo: '',
      orderBy: 'id', sortingOrder: 'DESC', limit: 10, currentPage: 1, totalItems: 0,
    };
  }

  // ==========================================================
  // LIST
  // ==========================================================
  load(now = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.isLoading = true;
      const limit = +this.config.limit || 10;
      const body: any = { limit, offset: (this.config.currentPage - 1) * limit };
      Object.keys(this.config).forEach(k => {
        if (['limit', 'currentPage', 'totalItems'].includes(k)) return;
        const v = this.config[k];
        if (Array.isArray(v) ? v.length : `${v ?? ''}`.trim() !== '') body[k] = typeof v === 'string' ? v.trim() : v;
      });
      this.api.post('expBl/getBls', body).subscribe({
        next: (r: any) => { this.bls = r?.data || []; this.config.totalItems = r?.count || 0; this.isLoading = false; },
        error: (e: any) => { this.isLoading = false; this.api.exceptionHandling(e); }
      });
    }, now ? 0 : 350);
  }
  search() { this.config.currentPage = 1; this.load(true); }
  clear() { this.resetConfig(); this.globalFilter = ''; this.router.navigate([], { queryParams: {} }); this.load(true); }

  get shownBls(): any[] {
    const q = this.globalFilter.trim().toUpperCase();
    if (!q) return this.bls;
    return this.bls.filter(b => Object.values(b).some(v => `${v ?? ''}`.toUpperCase().includes(q)));
  }
  sortBy(key: string) {
    if (this.config.orderBy === key) this.config.sortingOrder = this.config.sortingOrder === 'ASC' ? 'DESC' : 'ASC';
    else { this.config.orderBy = key; this.config.sortingOrder = 'ASC'; }
    this.search();
  }
  get statusLabel() {
    const n = this.config.blStatus.length;
    return !n ? 'All statuses' : this.config.blStatus.map((s: string) => this.statusText(s)).join(', ');
  }
  toggleStatus(k: string) { const l: string[] = this.config.blStatus, i = l.indexOf(k); i >= 0 ? l.splice(i, 1) : l.push(k); }
  statusText(k: string) { return this.statuses.find(s => s.key === k)?.label || k; }
  statusClass(k: string) { return k === 'CONFIRMED_BL' ? 'bg-success-transparent' : 'bg-warning-transparent'; }
  shipLabel(v: string) { return this.shipmentTypes.find(s => s.value === v)?.label || (v || '').replace(/_/g, ' '); }

  @HostListener('document:mousedown', ['$event'])
  onDoc(ev: MouseEvent) {
    if (this.statusOpen && !(ev.target as HTMLElement)?.closest?.('.bl-status-dd')) this.statusOpen = false;
  }

  get totalPages() { return Math.max(1, Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10))); }
  go(p: number) { if (p < 1 || p > this.totalPages) return; this.config.currentPage = p; this.load(true); }
  get pages(): number[] {
    const t = this.totalPages, c = this.config.currentPage, s = Math.max(1, Math.min(c - 2, t - 4)), e = Math.min(t, s + 4);
    return Array.from({ length: e - s + 1 }, (_, i) => s + i);
  }

  exportExcel() {
    if (!this.shownBls.length) { this.api.solidErrorMessage('Nothing to export'); return; }
    const rows = this.shownBls.map(b => ({
      'Status': this.statusText(b.blStatus), 'BL No': b.blNo || '', 'BL Type': b.blType, 'Date of Issue': b.dateOfIssue || '',
      'Booking No': b.bookingNo, 'Booking Ref': b.bookingRef || '', 'Shipment Type': this.shipLabel(b.shipmentType),
      'Shipper': b.shipper || '', 'Consignee': b.consignee || '', 'Vessel': b.vessel || '', 'Voyage': b.voyageNo || '',
      'Port of Loading': b.portOfLoading || '', 'Port of Discharge': b.portOfDischarge || '', 'Final Destination': b.finalDestination || '',
      'Packages': [b.noOfPackages, b.packageType].filter(Boolean).join(' '), 'Gross Wt': b.grossWt || '',
      'Containers': b.containerNos || '', 'No of Container': b.noOfContainer || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bills of Lading');
    XLSX.writeFile(wb, `export-bl-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  // ==========================================================
  // DETAIL
  // ==========================================================
  get isDraft() { return this.bl?.blStatus === 'DRAFT_BL'; }

  openBl(row: any, then?: 'PREVIEW') {
    this.api.post('expBl/getBl', { id: row.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'BL not found'); return; }
        this.setBl(r.data);
        this.tab = 'MAIN';
        this.loadHistory();
        if (then === 'PREVIEW') { this.preview(); return; }
        $('#blModal').modal('show');
        this.logView('VIEW');
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not open the BL'),
    });
  }
  private setBl(data: any) {
    const b = JSON.parse(JSON.stringify(data));
    b.containers = (b.containers || []).map((c: any) => ({ ...c }));
    b.otherCharges = (b.otherCharges || []).map((c: any) => ({ ...c, editing: false }));
    ['blIssuerInternal', 'notifySameAsConsignee', 'shippedOnBoard', 'freeze', 'containerFormat'].forEach(k => b[k] = !!b[k]);
    b.blFormat = this.normFormat(b.blFormat);
    this.bl = b;
  }
  closeBl() { $('#blModal').modal('hide'); this.bl = null; }

  historyError = '';
  loadHistory() {
    if (!this.bl?.id) return;
    this.historyError = '';
    this.api.post('expBl/getHistory', { id: this.bl.id }).subscribe({
      next: (r: any) => { this.history = r?.data || []; if (r?.status !== 1) this.historyError = r?.message || 'Could not load history'; },
      error: (e: any) => { this.history = []; this.historyError = e?.error?.message ? `${e.error.message}${e.error.error ? ' — ' + e.error.error : ''}` : `Could not load history (${e?.status || 'no response'})`; },
    });
  }

  openBooking() {
    if (!this.bl?.bookingNo) return;
    this.closeBl();
    this.router.navigate(['/exp-booking'], { queryParams: { bookingNo: this.bl.bookingNo } });
  }

  // ── parties ──
  /** every company in every party dropdown — a company's type is only information (a shipper can also be a liner) */
  companiesOf(_type?: string) { return this.companies; }
  branchesOf(key: PartyKey): string[] {
    const p = this.bl?.parties?.[key];
    const c = this.companies.find(x => x.id === p?.companyId) || this.companies.find(x => x.companyName === p?.name);
    const list = (c?.branches || []).map((b: any) => b.city);
    return p?.branch && !list.includes(p.branch) ? [p.branch, ...list] : list;
  }
  onPartyPicked(key: PartyKey, c: any) {
    const p = this.bl.parties[key];
    if (!c) { p.companyId = null; return; }
    p.companyId = c.id; p.name = c.companyName; p.printName = c.companyName;
    const br = (c.branches || []).find((b: any) => b.isDefault) || (c.branches || [])[0];
    this.applyBranch(key, br?.city || '');
    this.syncNotify();
  }
  applyBranch(key: PartyKey, city: string) {
    const p = this.bl.parties[key];
    p.branch = city;
    const c = this.companies.find(x => x.id === p.companyId) || this.companies.find(x => x.companyName === p.name);
    const br = (c?.branches || []).find((b: any) => b.city === city);
    if (br) p.address = `${br.address || ''}`.toUpperCase();
    this.syncNotify();
  }
  /** "Notify same as consignee" keeps Notify Party 1 a copy of the consignee */
  syncNotify() {
    if (this.bl?.notifySameAsConsignee) this.bl.parties.notify1 = { ...this.bl.parties.consignee };
  }

  // ── vessel ──
  hasVessel(name: string) { return this.vessels.some(v => `${v.vesselName}`.toUpperCase() === `${name || ''}`.toUpperCase()); }

  // Add Vessel popup — same as the booking's (saves to the Vessel master)
  vesselEdit: any = {};
  isSavingVessel = false;
  openVesselModal() {
    this.vesselEdit = { vesselCode: '', vesselName: '', vesselImo: '', liner: '', description: '' };
    $('#blVesselModal').modal('show');
  }
  closeVessel() { $('#blVesselModal').modal('hide'); this.vesselEdit = {}; }
  saveVessel() {
    const v = this.vesselEdit;
    if (!`${v.vesselName || ''}`.trim()) { this.api.solidErrorMessage('Vessel name is required'); return; }
    if (`${v.vesselImo || ''}`.trim() && !/^\d{7}$/.test(`${v.vesselImo}`.trim())) { this.api.solidErrorMessage('Vessel IMO must be 7 digits'); return; }
    if (this.isSavingVessel) return;
    this.isSavingVessel = true;
    this.api.post('vessel/create', { ...v, vesselName: `${v.vesselName}`.trim() }).subscribe({
      next: (r: any) => {
        this.isSavingVessel = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Failed to add vessel'); return; }
        this.vessels = [...this.vessels, r.data].sort((a, b) => `${a.vesselName || ''}`.localeCompare(`${b.vesselName || ''}`));
        if (this.bl) this.bl.vessel = r.data.vesselName;      // select the new vessel
        this.api.successMessage(r.message || 'Vessel added');
        this.closeVessel();
      },
      error: (e: any) => { this.isSavingVessel = false; this.api.solidErrorMessage(e?.error?.message || 'Failed to add vessel'); },
    });
  }

  /** same mapping as the backend; old values (EXPRESS_Format, DRAFT_BL …) still open */
  private normFormat(v: any): string {
    const x = `${v ?? ''}`.toUpperCase().trim().replace(/[\s-]+/g, '_');
    if (this.blFormats.some(f => f.value === x)) return x;
    if (x.startsWith('MBL')) return /EXP/.test(x) ? 'MBL_EXP' : 'MBL_ORG';
    if (x.includes('AMS')) return 'AMS_CHECKLIST';
    if (x.includes('ACI')) return 'ACI_FILLING';
    if (/EXPRESS|SEAWAY|TELEX/.test(x)) return 'EXPRESS';
    if (x.includes('DRAFT')) return 'DRAFT';
    return 'ORIGINAL';
  }
  isExpressFormat(f: string) { return f === 'EXPRESS' || f === 'MBL_EXP'; }
  isOriginalFormat(f: string) { return f === 'ORIGINAL' || f === 'MBL_ORG'; }
  formatLabel(f: string) { return this.blFormats.find(x => x.value === f)?.label || f; }

  /** EXPRESS / MBL EXP = 0 originals + 1 copy; back to ORIGINAL / MBL ORG restores 3 originals */
  onFormatChange() {
    const b = this.bl;
    if (this.isExpressFormat(b.blFormat)) { b.noOfOriginals = '0'; b.copies = '1'; b.releaseType = 'EXPRESS RELEASE'; }
    else if (this.isOriginalFormat(b.blFormat)) {
      if (!(parseInt(b.noOfOriginals, 10) > 0)) b.noOfOriginals = '3';
      if (b.releaseType === 'EXPRESS RELEASE') b.releaseType = 'ORIGINAL RELEASE';
    }
  }

  // ── freight ──
  onFreightChange() {
    this.bl.freightText = this.bl.freight === 'C' ? 'FREIGHT COLLECT' : 'FREIGHT PREPAID';
    this.bl.freightPayable = this.bl.freight === 'C' ? 'DESTINATION' : 'ORIGIN';
  }

  // ── other charges ──
  addCharge() { this.bl.otherCharges.push({ chargeDesc: '', amount: '', editing: true }); }
  removeCharge(i: number) { this.bl.otherCharges.splice(i, 1); this.sumCharges(); }
  sumCharges() {
    const t = this.bl.otherCharges.reduce((s: number, c: any) => s + (parseFloat(c.amount) || 0), 0);
    this.bl.chargesTotal = t ? t.toFixed(2) : '';
  }

  // ── containers ──
  addContainer() { this.bl.containers.push({ contNo: '', contType: '', linerSealNo: '', customSealNo: '', otSealNo: '', docNoOfPkgs: '', docGrossWt: '', docNetWt: '', docVolume: '' }); }
  removeContainer(i: number) { this.bl.containers.splice(i, 1); }
  get containerSummary(): string {
    const c: any = {};
    this.bl.containers.filter((x: any) => x.contNo).forEach((x: any) => { const t = `${x.contType || 'CONTAINER'}`.toUpperCase(); c[t] = (c[t] || 0) + 1; });
    return Object.entries(c).map(([t, n]) => `${n}*${t}`).join(', ');
  }
  /** rebuilds CONTAINER INFO from the container rows (Container Format = one line per container) */
  buildContainerInfo() {
    const U = (v: any) => `${v ?? ''}`.trim().toUpperCase();
    const rows = this.bl.containers.filter((c: any) => U(c.contNo));
    if (this.bl.containerFormat) {
      this.bl.containerInfo = rows.length ? ['CONTAINER NO / TYPE / LINER SEAL / CUSTOM SEAL / PKGS / GROSS WT']
        .concat(rows.map((c: any) => [`${U(c.contNo)} / ${U(c.contType)}`, U(c.linerSealNo) || '-', U(c.customSealNo) || '-',
          `${U(c.docNoOfPkgs) || '-'} PKGS`, `${U(c.docGrossWt) || '-'} KGS`].join(' / '))).join('\n') : '';
    } else {
      this.bl.containerInfo = rows.map((c: any) => [
        'CONTAINER NO.', `${U(c.contNo)}${c.contType ? ' / ' + U(c.contType) : ''}`,
        'LINER SEAL NO.', U(c.linerSealNo), 'CUSTOM SEAL NO.', U(c.customSealNo),
        ...(U(c.docNoOfPkgs) || U(c.docGrossWt) ? [`${U(c.docNoOfPkgs) || '-'} PKGS / ${U(c.docGrossWt) || '-'} KGS`] : []),
      ].join('\n')).join('\n\n');
    }
  }
  /** totals of the container rows → packages / weights / volume on BL MAIN */
  copyContainerTotals() {
    const sum = (k: string) => this.bl.containers.reduce((s: number, c: any) => s + (parseFloat(c[k]) || 0), 0);
    const pk = sum('docNoOfPkgs'), gw = sum('docGrossWt'), nw = sum('docNetWt'), vol = sum('docVolume');
    if (pk) this.bl.noOfPackages = String(pk);
    if (gw) this.bl.grossWt = gw.toFixed(3).replace(/\.?0+$/, '');
    if (nw) this.bl.netWt = nw.toFixed(3).replace(/\.?0+$/, '');
    if (vol) this.bl.volumeCbm = vol.toFixed(3).replace(/\.?0+$/, '');
    this.bl.noOfContainer = this.containerSummary || this.bl.noOfContainer;
    this.api.successMessage('Packages, weights and volume taken from the containers');
  }

  // ── description ──
  count(v: any) { return `${v || ''}`.length; }
  openAnnexure() { this.annexureDraft = this.bl.annexure || ''; $('#blAnnexureModal').modal('show'); }
  saveAnnexure() { this.bl.annexure = this.annexureDraft; $('#blAnnexureModal').modal('hide'); }
  closeAnnexure() { $('#blAnnexureModal').modal('hide'); }

  // ==========================================================
  // SAVE / CONFIRM / REVERT / REFRESH / DELETE
  // ==========================================================
  private payload() {
    const b = this.bl;
    return { ...b, otherCharges: (b.otherCharges || []).map(({ chargeDesc, amount }: any) => ({ chargeDesc, amount })) };
  }
  private validate(): string {
    if (this.count(this.bl.description) > this.TEXT_LIMIT) return `Description is over ${this.TEXT_LIMIT} characters — move the rest to the Annexure`;
    if (this.count(this.bl.marksAndNos) > this.TEXT_LIMIT) return `Marks & Nos is over ${this.TEXT_LIMIT} characters`;
    return '';
  }
  update(after?: () => void) {
    if (!this.isDraft || this.isSaving) return;
    const err = this.validate();
    if (err) { this.api.solidErrorMessage(err); return; }
    this.isSaving = true;
    this.api.post('expBl/update', this.payload()).subscribe({
      next: (r: any) => {
        this.isSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save'); return; }
        this.setBl(r.data); this.loadHistory(); this.load(true);
        if (after) after();
        else { this.api.successMessage('BL updated'); this.askBookingUpdate(r.bookingDiff); }
      },
      error: (e: any) => { this.isSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Could not save'); },
    });
  }
  confirm() {
    if (!this.isDraft) return;
    this.update(() => {
      this.api.post('expBl/confirm', { id: this.bl.id }).subscribe({
        next: (r: any) => {
          if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not confirm'); return; }
          this.setBl(r.data); this.loadHistory(); this.load(true);
          this.api.successMessage(r.message);
          this.askBookingUpdate(r.bookingDiff);   // final stage: ask before the BL No / changes go to the booking
        },
        error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not confirm'),
      });
    });
  }
  // ── BL changes → booking (asked first) ──
  //   After Update / Confirm the server lists the BL values that differ from the booking. Tick which to copy.
  bookingDiff: { key: string; label: string; booking: string; bl: string; pick?: boolean }[] = [];
  applyingToBooking = false;
  private askBookingUpdate(diff: any) {
    if (!Array.isArray(diff) || !diff.length) return;
    this.bookingDiff = diff.map((x: any) => ({ ...x, pick: true }));
    $('#blBookingSyncModal').modal('show');
  }
  get pickedDiff() { return this.bookingDiff.filter(x => x.pick); }
  toggleAllDiff(on: boolean) { this.bookingDiff.forEach(x => x.pick = on); }
  skipBookingUpdate() { $('#blBookingSyncModal').modal('hide'); this.bookingDiff = []; }
  applyBookingUpdate() {
    const keys = this.pickedDiff.map(x => x.key);
    if (!keys.length) { this.skipBookingUpdate(); return; }
    if (this.applyingToBooking) return;
    this.applyingToBooking = true;
    this.api.post('expBl/applyToBooking', { id: this.bl.id, keys }).subscribe({
      next: (r: any) => {
        this.applyingToBooking = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not update the booking'); return; }
        this.api.successMessage(r.message || 'Booking updated');
        this.skipBookingUpdate();
      },
      error: (e: any) => { this.applyingToBooking = false; this.api.solidErrorMessage(e?.error?.message || 'Could not update the booking'); },
    });
  }

  openRevert() { this.revertReason = ''; $('#blRevertModal').modal('show'); }
  closeRevert() { $('#blRevertModal').modal('hide'); }
  doRevert() {
    if (!this.revertReason.trim()) { this.api.solidErrorMessage('Give a reason'); return; }
    this.api.post('expBl/revertToDraft', { id: this.bl.id, reason: this.revertReason.trim() }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not revert'); return; }
        this.closeRevert(); this.setBl(r.data); this.loadHistory(); this.load(true);
        this.api.successMessage(r.message);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not revert'),
    });
  }
  refreshFromBooking() {
    if (!this.isDraft) return;
    this.api.post('expBl/refreshFromBooking', { id: this.bl.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not refresh'); return; }
        this.setBl(r.data); this.loadHistory(); this.load(true);
        this.api.successMessage(r.message);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not refresh'),
    });
  }
  deleteDraft() {
    if (!this.isDraft) return;
    this.api.post('expBl/delete', { id: this.bl.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not delete'); return; }
        this.closeBl(); this.load(true); this.api.successMessage(r.message);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not delete'),
    });
  }

  // ==========================================================
  // PREVIEW XLS
  // ==========================================================
  /** History tab: who opened / previewed / exported this BL (same person + action within 10 min is logged once) */
  private logView(action: 'VIEW' | 'PREVIEW' | 'EXPORT_XLS', note = '') {
    const id = this.bl?.id;
    if (!id) return;
    this.api.post('log/view', { module: 'EXP_BL', recordId: id, action, note }).subscribe({
      next: (r: any) => { if (r?.logged && this.bl?.id === id) this.loadHistory(); }, error: () => {},
    });
  }

  /** History tab: badge colour per action */
  historyClass(a: string) {
    return ({ CREATE: 'bg-success-transparent', UPDATE: 'bg-primary-transparent', VIEW: 'bg-light text-muted', PREVIEW: 'bg-info-transparent',
      PRINT: 'bg-info-transparent', EXPORT_XLS: 'bg-info-transparent', DELETE: 'bg-danger-transparent', CANCEL: 'bg-danger-transparent',
      CONFIRM: 'bg-success-transparent', FINALIZE: 'bg-success-transparent', REVERT: 'bg-warning-transparent' } as any)[a] || 'bg-secondary-transparent';
  }

  previewXls() {
    const b = this.bl;
    if (!b) return;
    this.logView('EXPORT_XLS');
    const P = (k: PartyKey) => b.parties[k] || {};
    const main: any[][] = [
      ['BILL OF LADING', this.printMode], ['Prints', this.printSummary], [],
      ['BL No', b.blNo], ['BL Type', b.blType], ['Status', this.statusText(b.blStatus)], ['BL Ref', b.blRef],
      ['Booking No', b.bookingNo], ['Shipment Type', this.shipLabel(b.shipmentType)], ['BL Issuer', b.blIssuer], [],
      ...this.partyBoxes.concat([{ key: 'notify1', label: 'NOTIFY PARTY 1', type: '' }, { key: 'notify2', label: 'NOTIFY PARTY 2', type: '' }])
        .flatMap(x => [[x.label, P(x.key).printName || P(x.key).name || ''], ['  Branch', P(x.key).branch || ''], ['  Address', P(x.key).address || '']]),
      [], ['Place of Receipt', b.placeOfReceipt], ['Port of Loading', b.portOfLoading], ['Port of Discharge', b.portOfDischarge],
      ['Place of Delivery', b.placeOfDelivery], ['Final Destination', b.finalDestination], ['Vessel / Voyage', [b.vessel, b.voyageNo].filter(Boolean).join(' / ')],
      ['No of Packages', [b.noOfPackages, b.packageType].filter(Boolean).join(' ')], ['Gross Wt', b.grossWt], ['Net Wt', b.netWt],
      ['Volume (CBM)', b.volumeCbm], ['Country of Origin', b.countryOfOrigin], ['Place of Issue', b.placeOfIssue], ['Date of Issue', b.dateOfIssue],
      ['Freight', `${b.freight || ''} ${b.freightText || ''}`.trim()], ['Freight Payable', b.freightPayable],
      ['Charges Total', b.chargesTotal], ['Charges Currency', b.chargesCurrency], ['No of Originals', b.noOfOriginals], ['Copies', b.copies],
      [], ['Invoice No / Date', [b.invoiceNo, b.invoiceDate].filter(Boolean).join(' / ')], ['SB No / Date', [b.sbNo, b.sbDate].filter(Boolean).join(' / ')],
      ['IEC Code', b.iecCode], ['PO No', b.poNo], ['No of Container', b.noOfContainer],
      ['Shipped on Board', b.shippedOnBoard ? `YES ${b.shippedOnBoardDate || ''}` : 'NO'],
      ['Original Seal', b.originalSeal], ['Additional Seal', b.additionalSeal], ['Other Seal', b.otherSeal], ['Release Type', b.releaseType],
      [], ['Description', b.description], ['Container Info', b.containerInfo], ['Marks & Nos', b.marksAndNos], ['Shipment Term', b.shipmentTerm],
      ...(b.annexure ? [['Annexure', b.annexure]] : []),
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(main.map(r => r.map(v => v ?? '')));
    ws['!cols'] = [{ wch: 22 }, { wch: 90 }];
    XLSX.utils.book_append_sheet(wb, ws, 'BL');
    const cs = XLSX.utils.json_to_sheet(b.containers.map((c: any) => ({
      'Container No': c.contNo, 'Container Type': c.contType, 'Liner Seal No': c.linerSealNo, 'Custom Seal No': c.customSealNo,
      'OT Seal No': c.otSealNo, 'Doc No of Pkgs': c.docNoOfPkgs, 'Doc Gross Wt': c.docGrossWt, 'Doc Net Wt': c.docNetWt, 'Doc Volume': c.docVolume,
    })));
    XLSX.utils.book_append_sheet(wb, cs, 'Containers');
    if (b.otherCharges.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(b.otherCharges.map((c: any) => ({ 'Charge Desc': c.chargeDesc, 'Amount': c.amount }))), 'Other Charges');
    XLSX.writeFile(wb, `BL-${`${b.blNo || b.id}`.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`);
  }

  // ==========================================================
  // PREVIEW (print)
  // ==========================================================
  previewRow(row: any) { this.openBl(row, 'PREVIEW'); }

  /** what PREVIEW prints. An unconfirmed BL prints as DRAFT, except the AMS / ACI checklists. */
  get printMode(): 'DRAFT' | 'ORIGINAL' | 'EXPRESS' | 'AMS' | 'ACI' {
    const f = this.bl?.blFormat;
    if (f === 'AMS_CHECKLIST') return 'AMS';
    if (f === 'ACI_FILLING') return 'ACI';
    if (!this.bl || f === 'DRAFT') return 'DRAFT';
    return this.isExpressFormat(f) ? 'EXPRESS' : 'ORIGINAL';
  }
  /** a BL that is not confirmed yet prints its chosen format with a DRAFT watermark and no signature */
  get draftCopy(): boolean { return !!this.bl && this.isDraft && (this.printMode === 'ORIGINAL' || this.printMode === 'EXPRESS'); }
  get printSummary(): string {
    const m = this.printMode, b = this.bl;
    const mbl = `${b?.blFormat || ''}`.startsWith('MBL') ? 'Master BL — ' : '';
    if (m === 'AMS') return 'AMS checklist — 1 page';
    if (m === 'ACI') return 'ACI filing — 1 page';
    if (m === 'DRAFT') return 'Draft — 1 page';
    const dc = this.draftCopy ? ' — DRAFT copy until the BL is confirmed' : '';
    if (m === 'EXPRESS') return `${mbl}Express release — 0 originals, 1 page${dc}`;
    const o = Math.max(1, parseInt(b.noOfOriginals, 10) || 0), c = Math.max(0, parseInt(b.copies, 10) || 0);
    return `${mbl}${o} original${o > 1 ? 's' : ''}${c ? ` + ${c} non negotiable cop${c > 1 ? 'ies' : 'y'}` : ''}${dc}`;
  }
  /** "(3) THREE ONLY" / "(0) ZERO" — as printed on the MTD */
  private numWords(n: number) {
    const w = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN'];
    return n === 0 ? '(0) ZERO' : `(${n}) ${w[n] ?? n} ONLY`;
  }

  /**
   * PREVIEW — Multimodal Transport Document layout (same boxes as the company's HBL print),
   * without the logo for now. Pages:
   *   ORIGINAL / MBL ORG → one "ORIGINAL" page per original + one "NON NEGOTIABLE" page per copy
   *   EXPRESS / MBL EXP  → one "EXPRESS RELEASE" page, originals (0) ZERO
   *   DRAFT              → one "DRAFT" page, unsigned, watermark
   *   AMS / ACI          → one checklist page, unsigned
   */
  preview() {
    const b = this.bl;
    if (!b) return;
    this.logView('PREVIEW', this.printSummary);
    const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const pre = (v: any) => esc(v).replace(/\n/g, '<br>');
    const dmy = (v: any, sep = '-') => { if (!v) return ''; const d = new Date(v); return isNaN(d.getTime()) ? esc(v) : [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join(sep) + sep + d.getFullYear(); };
    const party = (k: PartyKey) => {
      const p = b.parties[k] || {};
      const name = k === 'consignee' && b.consigneeToOrder ? `${esc(b.consigneeToOrder)}<br>${esc(p.printName || p.name)}` : esc(p.printName || p.name);
      return `${name}${p.address ? '<br>' + pre(p.address) : ''}`;
    };
    const notify = b.notifySameAsConsignee ? 'SAME AS CONSIGNEE'
      : [party('notify1'), (b.parties.notify2?.printName || b.parties.notify2?.name) ? party('notify2') : ''].filter(Boolean).join('<br><br>');
    const pkgs = [b.noOfPackages, b.packageType].filter(Boolean).join('<br>');
    const issuer = b.blIssuer || this.OWN.name;
    const isMbl = `${b.blFormat || ''}`.startsWith('MBL');

    const mode = this.printMode;
    const originals = mode === 'ORIGINAL' ? Math.max(1, parseInt(b.noOfOriginals, 10) || 0) : 0;
    const copies = mode === 'ORIGINAL' ? Math.max(0, parseInt(b.copies, 10) || 0) : 0;
    type Pg = { kind: 'DRAFT' | 'ORIGINAL' | 'COPY' | 'EXPRESS' | 'CHECK'; label: string };
    const pages: Pg[] =
        mode === 'DRAFT'   ? [{ kind: 'DRAFT', label: 'DRAFT' }]
      : mode === 'AMS'     ? [{ kind: 'CHECK', label: 'AMS CHECKLIST' }]
      : mode === 'ACI'     ? [{ kind: 'CHECK', label: 'ACI FILING' }]
      : mode === 'EXPRESS' ? [{ kind: 'EXPRESS', label: 'EXPRESS RELEASE' }]
      : [...Array.from({ length: originals }, () => ({ kind: 'ORIGINAL' as const, label: 'ORIGINAL' })),
         ...Array.from({ length: copies }, () => ({ kind: 'COPY' as const, label: 'NON NEGOTIABLE' }))];

    const clauses = [b.freightText, b.originalSeal, b.additionalSeal, b.otherSeal].filter(Boolean).map(pre).join('<br><br>');
    const terms = `Received by carrier the goods as specified above in apparent good condition at the place of receipt for transport and delivery as
      mentioned above, unless otherwise stated. Carrier does not certify the contents of packages and is not responsible for shortages therein.
      The carrier in accordance with the provision contained in the Bill of lading undertakes to perform or to procure the performance of the carrier
      from the place at which goods are taken in charge, to the place designated for delivery and assumes responsibility for such transport.
      By accepting this Bill of lading, the Merchant expressly agrees to be bound by all the terms, conditions, clauses, and exceptions on both sides
      of the Bill of lading whether typed, printed or otherwise. For freight prepaid Bills of lading, delivery of cargo is subject to realization of
      freight payment/cheque. Demurrage/detention charges at port of destination payable by consignee as per liner tariff.`;
    const surrender = `One (1) of the original Bill of lading(s) must be surrendered, duly endorsed in exchange for the goods in witness whereof
      the original Bill of lading all this tenor and date have been signed in the number indicated above one of which being accomplished the others(s) to be void.`;

    const one = (pg: Pg) => {
      const unsigned = pg.kind === 'DRAFT' || pg.kind === 'CHECK' || this.draftCopy;
      const origText = pg.kind === 'DRAFT' || pg.kind === 'CHECK' ? '' : this.numWords(pg.kind === 'EXPRESS' ? 0 : originals);
      const sob = b.shippedOnBoard ? `SHIPPED ON BOARD<br>DATE: <b>${dmy(b.shippedOnBoardDate, '.')}</b>` : '';
      return `<div class="page">
      ${pg.kind === 'DRAFT' || this.draftCopy ? '<div class="wm">DRAFT</div>' : ''}
      <div class="doc-title">MULTIMODAL TRANSPORT DOCUMENT</div>
      <table class="g">
        <colgroup><col style="width:23%"><col style="width:24%"><col style="width:16%"><col style="width:13%"><col style="width:24%"></colgroup>
        <!-- shipper | reference / BL no -->
        <tr><td colspan="2" rowspan="2" class="party"><span class="lbl">Shipper / Consignor</span>${party('shipper')}</td>
            <td colspan="2"><span class="lbl">Reference No;</span>${esc(b.bookingNo || b.blRef)}</td>
            <td><span class="lbl">MTD / BL No;</span>${esc(b.blNo)}</td></tr>
        <!-- issuer block (no logo yet) -->
        <tr><td colspan="3" rowspan="2" class="issuer">
              <div class="iname">${esc(issuer)}</div>
              <div class="iaddr">${pre(this.OWN.address)}</div>
              ${isMbl ? '<div class="imbl">MASTER BILL OF LADING</div>' : ''}</td></tr>
        <tr><td colspan="2" class="party"><span class="lbl">Consignee <i>(If 'To Order' so Indicate)</i></span>${party('consignee')}</td></tr>
        <!-- notify | terms -->
        <tr><td colspan="2" class="party"><span class="lbl">Notify Party <i>(No claim shall attach for failure to notify)</i></span>${notify}</td>
            <td colspan="3" rowspan="2" class="terms">${terms}</td></tr>
        <tr><td><span class="lbl">Place of receipt</span>${esc(b.placeOfReceipt || 'NA')}</td>
            <td><span class="lbl">Port of loading</span>${esc(b.portOfLoading)}</td></tr>
        <tr><td><span class="lbl">Port of discharge</span>${esc(b.portOfDischarge)}</td>
            <td><span class="lbl">Place of delivery</span>${esc(b.placeOfDelivery || b.finalDestination)}</td>
            <td colspan="3" class="big">${esc(pg.label)}</td></tr>
        <tr><td colspan="2"><span class="lbl">Vessel / Voyage:</span>${esc([b.vessel, b.voyageNo].filter(Boolean).join(' V.'))}</td>
            <td><span class="lbl">No of originals;</span>${esc(origText)}</td>
            <td><span class="lbl">Freight payable at;</span>${esc(b.freightPayable)}</td>
            <td><span class="lbl">Type of movement;</span>${esc(b.shipmentTerm)}</td></tr>
      </table>

      <table class="g cargo">
        <colgroup><col style="width:19%"><col style="width:8%"><col style="width:50%"><col style="width:23%"></colgroup>
        <tr class="hd"><td>Marks &amp; Nos/Container Nos</td><td>No of Pkgs</td>
            <td>Number and kind of packages / general description of goods (Said to contain)</td>
            <td>Gross weight &nbsp;&nbsp; Measurement</td></tr>
        <tr><td><div class="col">
              <div>${pre(b.marksAndNos)}</div>
              <div class="bottom">${pre(b.containerInfo)}${clauses ? '<br><br>' + clauses : ''}</div></div></td>
            <td>${pkgs}</td>
            <td><div class="col">
              <div>${pre(b.description)}${b.annexure ? '<br><br>*** CONTINUED ON ATTACHED ANNEXURE ***' : ''}</div>
              <div class="bottom center"><b>Above particulars as declared by shipper/consignor</b></div></div></td>
            <td><div class="col">
              <div>${b.grossWt ? esc(b.grossWt) + ' KGS' : ''}${b.netWt ? '<br><br>NET WEIGHT<br>' + esc(b.netWt) + ' KGS' : ''}${b.volumeCbm ? '<br><br>' + esc(b.volumeCbm) + ' CBM' : ''}</div>
              <div class="bottom">${sob}</div></div></td></tr>
        <tr><td colspan="3" class="right"><b>Total number of containers / packages</b></td>
            <td>${esc(b.totalShipmentDesc || b.noOfContainer)}</td></tr>
      </table>

      <table class="g">
        <colgroup><col style="width:47%"><col style="width:22%"><col style="width:31%"></colgroup>
        <tr><td rowspan="3" class="agent"><span class="lbl">Delivery agent;</span>${party('overseasAgent')}</td>
            <td colspan="2" class="small">${surrender}</td></tr>
        <tr><td class="center"><b>Place &amp; Date of issue;</b></td>
            <td class="center">${unsigned ? '' : `${esc(b.placeOfIssue)} &nbsp;&nbsp; ${dmy(b.dateOfIssue, ' / ')}`}</td></tr>
        <tr><td colspan="2" class="sign">${unsigned ? '' : `<div class="for">For <b>${esc(issuer)}</b></div>
              <div class="auth">${pg.kind === 'COPY' ? 'As carrier<br>' : ''}Authorised Signatory</div>`}</td></tr>
        <tr><td class="small">Weight and measurement of container not to be included<br>(Terms continued on back hereof)</td><td colspan="2" class="nt"></td></tr>
      </table></div>
      ${b.annexure ? `<div class="page annex"><div class="doc-title">ANNEXURE TO MTD / BL NO ${esc(b.blNo)} — ${esc(pg.label)}</div><div class="mono">${pre(b.annexure)}</div></div>` : ''}`;
    };

    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) { this.api.solidErrorMessage('Allow pop-ups to preview'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>BL ${esc(b.blNo)} — ${esc(this.formatLabel(b.blFormat))}</title><style>
      @page { size: A4; margin: 8mm 10mm; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: Calibri, Carlito, Arial, Helvetica, sans-serif; font-size: 10px; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { width: 190mm; margin: 0 auto; position: relative; page-break-after: always; break-after: page; }
      .page:last-child { page-break-after: auto; break-after: auto; }
      .doc-title { font-family: Cambria, 'Times New Roman', serif; font-weight: bold; font-size: 15px; margin: 2px 0 1px; }
      table.g { width: 100%; border-collapse: collapse; table-layout: fixed; }
      table.g + table.g { margin-top: -1px; }
      table.g td { border: 1px solid #777; vertical-align: top; padding: 2px 5px; line-height: 1.25; }
      .lbl { display: block; font-family: Cambria, 'Times New Roman', serif; font-weight: bold; font-size: 9px; }
      .lbl i { font-weight: normal; font-style: normal; }
      .party { height: 23mm; }
      .issuer { text-align: center; vertical-align: middle !important; height: 38mm; font-family: Cambria, 'Times New Roman', serif; }
      .iname { font-size: 15px; font-weight: bold; color: #7a1a3a; margin-bottom: 4px; }
      .iaddr { font-size: 9.5px; }
      .imbl { margin-top: 6px; font-weight: bold; letter-spacing: 1px; }
      .terms { font-family: Cambria, 'Times New Roman', serif; font-size: 8.6px; text-align: justify; line-height: 1.3; }
      .big { text-align: center; font-family: Cambria, 'Times New Roman', serif; font-size: 20px; font-weight: bold; vertical-align: middle !important; letter-spacing: .5px; }
      .nt { border-top: 0 !important; }
      .cargo .hd td { font-family: Cambria, 'Times New Roman', serif; font-weight: bold; font-size: 9px; }
      .cargo .col { height: 118mm; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
      .cargo .bottom { margin-top: 8px; }
      .center { text-align: center; } .right { text-align: right; }
      .agent { height: 28mm; }
      .small { font-family: Cambria, 'Times New Roman', serif; font-size: 8.6px; text-align: justify; }
      .sign { height: 20mm; position: relative; font-family: Cambria, 'Times New Roman', serif; }
      .sign .for { text-align: right; font-size: 13px; }
      .sign .auth { position: absolute; right: 6px; bottom: 3px; text-align: right; font-weight: bold; font-size: 12.5px; }
      .wm { position: absolute; top: 42%; left: 0; right: 0; text-align: center; font-size: 120px; color: rgba(200, 0, 0, .12); transform: rotate(-28deg); pointer-events: none; font-weight: bold; }
      .mono { font-family: 'Courier New', monospace; font-size: 10px; line-height: 1.3; margin-top: 6px; }
    </style></head><body>${pages.map(one).join('')}<script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
  }
}
