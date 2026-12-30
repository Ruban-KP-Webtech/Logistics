import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';
import { UNIT_OPTIONS, hasUnit } from '../../../services/units/unit-options';
import { CompanyPickerComponent } from '../../../components/company-picker/company-picker.component';
import { calcBill, calcItem, fyOf, gstStateCode, isIntraState } from '../../../services/billing/billing-util';
import { ContractRates, markLine, contractNote, discountPct } from '../../../services/contract/contract-rates';

declare var $: any;

@Component({
  selector: 'app-exp-billing',
  standalone: true,
  imports: [CommonModule, FormsModule, CompanyPickerComponent],
  templateUrl: './exp-billing.component.html',
  styleUrl: './exp-billing.component.scss'
})
export class ExpBillingComponent implements OnInit, OnDestroy {

  /** which bookings this page bills: EXP (Export → Billing) or IMP (Import → Billing CHA) — from the route's data.bookingModule */
  mod: 'EXP' | 'IMP' = 'EXP';
  get isImport() { return this.mod === 'IMP'; }

  // ── options ──
  statuses = [
    { key: 'DRAFT_BILL', label: 'Draft' }, { key: 'FINAL_BILL', label: 'Final' },
    { key: 'PRINTED_BILL', label: 'Printed' }, { key: 'CANCELLED', label: 'Cancelled' },
  ];
  billTypes = ['Tax Invoice', 'Bill of Supply', 'SEZ Invoice', 'Purchase Bill', 'TRANSPORT CHARGES', 'FREIGHT CHARGES',
               'CFS CHARGES', 'CUSTOMS CHARGES', 'LINER CHARGES', 'DOCUMENTATION CHARGES', 'OTHER CHARGES'];
  shipmentTypes = [
    { value: 'EXP_SEA_FCL', label: 'EXP SEA FCL' }, { value: 'EXP_SEA_LCL', label: 'EXP SEA LCL' },
    { value: 'EXP_AIR', label: 'EXP AIR' }, { value: 'EXP_OTHERS', label: 'EXP OTHERS' },
    { value: 'CROSSCOUNTRY_EXP_FCL', label: 'CROSS COUNTRY EXP FCL' }, { value: 'CROSSCOUNTRY_EXP_LCL', label: 'CROSS COUNTRY EXP LCL' },
    { value: 'CROSSCOUNTRY_EXP_AIR', label: 'CROSS COUNTRY EXP AIR' },
  ];
  orderFields = [
    { key: 'id', label: 'Created' }, { key: 'billNo', label: 'Bill No' }, { key: 'billDate', label: 'Bill Date' },
    { key: 'bookingNo', label: 'Booking No' }, { key: 'billToName', label: 'Bill To' }, { key: 'totalAmount', label: 'Total' },
  ];
  currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  unitOptions = UNIT_OPTIONS;
  hasUnit = hasUnit;
  roundingModes = ['NONE', 'HALF EVEN', 'ROUND OFF', 'ROUND UP', 'ROUND DOWN'];
  tdsPercents = [0, 1, 2, 5, 10];
  states = ['TAMIL NADU', 'KERALA', 'KARNATAKA', 'ANDHRA PRADESH', 'TELANGANA', 'MAHARASHTRA', 'GUJARAT', 'DELHI',
            'WEST BENGAL', 'UTTAR PRADESH', 'RAJASTHAN', 'PUNJAB', 'HARYANA', 'MADHYA PRADESH', 'ODISHA', 'OTHER TERRITORY'];
  bankAccounts = ['YES BANK', 'HDFC BANK', 'ICICI BANK', 'STATE BANK OF INDIA'];
  printFormats = ['Sea Exp Format', 'Air Exp Format', 'Simple Format'];
  financialYears: string[] = [];

  // ── list ──
  config: any = {};
  bills: any[] = [];
  isLoading = true;
  globalFilter = '';
  statusOpen = false;
  private timer: any = null;

  // ── detail ──
  bill: any = null;
  isSaving = false;
  detailTab: 'DETAILS' | 'HISTORY' = 'DETAILS';
  history: any[] = [];
  companies: any[] = [];
  cancelReason = '';

  // Booking Rates: the booking's lines not on any bill yet — move the ones you want into Bill Items
  bookingRates: any[] = [];
  printInfo: any = {};   // booking details for the printed invoice
  bookingParties: { name: string; role: string; roles?: string[]; companyId?: number }[] = [];
  quotationId: number | null = null;
  dragFrom: 'RATES' | 'ITEMS' | null = null;
  private dragRow: any = null;

  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    this.mod = this.route.snapshot.data['bookingModule'] === 'IMP' ? 'IMP' : 'EXP';
    if (this.isImport) this.shipmentTypes = [
      { value: 'IMP_SEA_FCL', label: 'IMP SEA FCL' }, { value: 'IMP_SEA_LCL', label: 'IMP SEA LCL' },
      { value: 'IMP_AIR', label: 'IMP AIR' }, { value: 'IMP_OTHERS', label: 'IMP OTHERS' },
      { value: 'IMP_BREAKBULK', label: 'IMP BREAK BULK' }, { value: 'IMP_EXBOND', label: 'IMP EXBOND' },
      { value: 'CROSSCOUNTRY_IMP_FCL', label: 'CROSS COUNTRY IMP FCL' }, { value: 'CROSSCOUNTRY_IMP_LCL', label: 'CROSS COUNTRY IMP LCL' },
      { value: 'CROSSCOUNTRY_IMP_AIR', label: 'CROSS COUNTRY IMP AIR' },
    ];
    const fy = fyOf();
    const start = 2000 + parseInt(fy.slice(0, 2), 10);
    this.financialYears = [0, 1, 2, 3].map(i => `${String(start - i).slice(2)}${String(start - i + 1).slice(2)}`);
    this.resetConfig();
    const q = this.route.snapshot.queryParamMap;
    if (q.get('bookingNo')) this.config.bookingNo = q.get('bookingNo');
    this.loadCompanies();
    this.load(true);
    const openId = q.get('bill');
    if (openId) this.openBill({ id: +openId });
  }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  // ── open-page tabs (services/page-tabs) ──
  /** back on this page from another tab: refresh the list, and reopen the bill that was open — fresh from the server */
  onTabReturn(modalId: string | null) {
    this.load(true);
    if (modalId === 'billModal' && this.bill?.id) this.openBill({ id: this.bill.id });
  }
  /** small text on this page's tab while a bill is waiting to reopen */
  tabHint() { return this.bill?.billNo || this.bill?.bookingNo || ''; }

  private resetConfig() {
    this.config = {
      billNo: '', bookingNo: '', bookingRef: '', billStatus: [] as string[], billFrom: '', billTo: '',
      bookingFrom: '', bookingTo: '', billKind: '', party: '', financialYear: '', containerNos: '',
      billType: '', shipmentType: '', orderBy: 'id', sortingOrder: 'DESC', sbNo: '', beNo: '', hblNo: '', mblNo: '',
      invoiceNo: '', billToName: '', limit: 10, currentPage: 1, totalItems: 0,
    };
  }

  loadCompanies() {
    this.api.post('company/getCompanies', {}).subscribe({ next: (r: any) => this.companies = r?.data || [], error: () => {} });
  }

  // ==========================================================
  // LIST
  // ==========================================================
  load(now = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.isLoading = true;
      const limit = +this.config.limit || 10;
      const body: any = { limit, offset: (this.config.currentPage - 1) * limit, bookingModule: this.mod };
      Object.keys(this.config).forEach(k => {
        if (['limit', 'currentPage', 'totalItems'].includes(k)) return;
        const v = this.config[k];
        if (Array.isArray(v) ? v.length : `${v ?? ''}`.trim() !== '') body[k] = typeof v === 'string' ? v.trim() : v;
      });
      this.api.post('expBill/getBills', body).subscribe({
        next: (r: any) => { this.bills = r?.data || []; this.config.totalItems = r?.count || 0; this.isLoading = false; },
        error: (e: any) => { this.isLoading = false; this.api.exceptionHandling(e); }
      });
    }, now ? 0 : 350);
  }
  search() { this.config.currentPage = 1; this.load(true); }
  clear() { this.resetConfig(); this.globalFilter = ''; this.router.navigate([], { queryParams: {} }); this.load(true); }

  /** quick filter over the loaded page (like the old screen's Global Filter) */
  get shownBills(): any[] {
    const q = this.globalFilter.trim().toUpperCase();
    if (!q) return this.bills;
    return this.bills.filter(b => Object.values(b).some(v => `${v ?? ''}`.toUpperCase().includes(q)));
  }

  sortBy(key: string) {
    if (this.config.orderBy === key) this.config.sortingOrder = this.config.sortingOrder === 'ASC' ? 'DESC' : 'ASC';
    else { this.config.orderBy = key; this.config.sortingOrder = 'ASC'; }
    this.search();
  }

  // status multi-select
  get statusLabel() {
    const n = this.config.billStatus.length;
    return !n ? 'All statuses' : n <= 2 ? this.config.billStatus.map((s: string) => this.statusText(s)).join(', ') : `${n} items selected`;
  }
  toggleStatus(k: string) {
    const l: string[] = this.config.billStatus, i = l.indexOf(k);
    i >= 0 ? l.splice(i, 1) : l.push(k);
  }
  statusText(k: string) { return this.statuses.find(s => s.key === k)?.label || k; }
  statusClass(k: string) {
    return { DRAFT_BILL: 'bg-warning-transparent', FINAL_BILL: 'bg-info-transparent', PRINTED_BILL: 'bg-success-transparent', CANCELLED: 'bg-danger-transparent' }[k] || 'bg-light';
  }
  shipLabel(v: string) { return this.shipmentTypes.find(s => s.value === v)?.label || v || ''; }
  partyName(b: any) { return b.billKind === 'PURCHASE' ? b.billFromName : b.billToName; }

  @HostListener('document:mousedown', ['$event'])
  onDoc(ev: MouseEvent) {
    if (this.statusOpen && !(ev.target as HTMLElement)?.closest?.('.bl-status-dd')) this.statusOpen = false;
  }

  // paging
  get totalPages() { return Math.max(1, Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10))); }
  go(p: number) { if (p < 1 || p > this.totalPages) return; this.config.currentPage = p; this.load(true); }
  get pages(): number[] {
    const t = this.totalPages, c = this.config.currentPage, s = Math.max(1, Math.min(c - 2, t - 4)), e = Math.min(t, s + 4);
    return Array.from({ length: e - s + 1 }, (_, i) => s + i);
  }

  exportExcel() {
    if (!this.shownBills.length) { this.api.solidErrorMessage('Nothing to export'); return; }
    const rows = this.shownBills.map(b => ({
      'Bill Status': this.statusText(b.billStatus), 'Bill No': b.billNo || '', 'Bill Date': b.billDate || '',
      'Kind': b.billKind, 'Applicable To': b.party, 'Bill To / Vendor': this.partyName(b), 'Bill Type': b.billType,
      'Booking No': b.bookingNo, 'Booking Date': b.bookingDate || '', 'Shipment Type': this.shipLabel(b.shipmentType),
      'Net Amount': b.netAmount, 'GST': b.gstAmount, 'Total': b.totalAmount,
    }));
    const ws = XLSX.utils.json_to_sheet(rows), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bills');
    XLSX.writeFile(wb, `export-bills-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  // ==========================================================
  // DETAIL
  // ==========================================================
  get isDraft() { return this.bill?.billStatus === 'DRAFT_BILL'; }
  get isSelling() { return this.bill?.billKind === 'SELLING'; }

  openBill(row: any, thenPrint = false) {
    this.api.post('expBill/getBill', { id: row.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Bill not found'); return; }
        this.bill = this.prepBill(r.data);
        // an empty draft (from Create Bill, nothing saved yet) is thrown away if it is closed without saving
        this.openedEmpty = r.data.billStatus === 'DRAFT_BILL' && !(r.data.items || []).length && !`${r.data.billToName || r.data.billFromName || ''}`.trim();
        this.printInfo = r.data.printInfo || {};
        this.detailTab = 'DETAILS';
        this.loadHistory();
        this.loadBookingRates();
        if (thenPrint) { this.print(); return; }
        $('#billModal').modal('show');
        this.logView('VIEW');
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not open bill'),
    });
  }
  closeBill() { $('#billModal').modal('hide'); this.bill = null; this.bookingRates = []; this.bookingParties = []; this.openedEmpty = false; }

  /** ✕ / Close: a draft that was empty when opened and never saved is deleted, so no blank drafts pile up */
  openedEmpty = false;
  closeBillByUser() {
    const b = this.bill;
    if (b?.id && this.openedEmpty && b.billStatus === 'DRAFT_BILL') {
      this.api.post('expBill/delete', { id: b.id }).subscribe({ next: () => this.load(true), error: () => this.load(true) });
    }
    this.closeBill();
  }

  /** bin on a draft row in the list */
  deleting: any = null;
  askDeleteRow(b: any) { this.deleting = b; $('#billDeleteModal').modal('show'); }
  closeDeleteRow() { $('#billDeleteModal').modal('hide'); this.deleting = null; }
  confirmDeleteRow() {
    const b = this.deleting;
    if (!b) return;
    this.api.post('expBill/delete', { id: b.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not delete'); return; }
        this.api.successMessage('Draft bill deleted — its booking rates can be billed again');
        this.closeDeleteRow(); this.load(true);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not delete'),
    });
  }

  /** server bill → screen bill (defaults for the fields kept in details) */
  private prepBill(data: any) {
    const b = calcBill({ ...data, items: (data.items || []).map((i: any) => ({ ...i })) });
    if (!b.imageHead) b.imageHead = 'YES';
    b.billToThirdParty = !!b.billToThirdParty; b.deliveryToThirdParty = !!b.deliveryToThirdParty;
    b.billToContact = b.billToContact || '';
    b.billType = b.billType || '';   // empty until Bill To is picked (shows ---SELECT---)
    return b;
  }

  loadBookingRates() {
    this.bookingRates = []; this.bookingParties = []; this.quotationId = null;
    if (!this.bill?.bookingId) return;
    this.api.post('expBill/getBookingRates', { id: this.bill.id }).subscribe({
      next: (r: any) => {
        const d = r?.data || {};
        // lines already moved into Bill Items on screen (not saved yet) stay out of the list
        const onBill = new Set((this.bill?.items || []).map((i: any) => this.srcKey(i.source)).filter(Boolean));
        this.bookingRates = (d.rates || []).filter((x: any) => !onBill.has(this.srcKey(x.source))).map((x: any) => calcItem({ ...x }));
        this.bookingParties = d.parties || [];
        this.quotationId = d.quotationId || null;
      },
      error: () => {},
    });
  }
  private srcKey(s: any) { return s ? `${s.set}|${s.party || ''}|${s.idx}` : null; }

  /** Booking Rates → Bill Items */
  moveToItems(r: any) {
    if (!this.isDraft || !r) return;
    const { chargeType, noOfUnits, ratePerUnit, unit, currency, exchangeRate, taxPct, remarks, source, payableBy } = r;
    this.bill.items.push(calcItem({ chargeType, noOfUnits, ratePerUnit, unit, currency, exchangeRate, taxPct, remarks, source, payableBy }));
    this.bookingRates = this.bookingRates.filter(x => x !== r);
    this.recalc();
  }
  /**
   * Whose rates the Bill To company gets:
   *   'B' = it is the booking's Consignee (buyer) → only B rates
   *   'S' = it is the booking's Shipper (seller)  → only S rates
   *   ''  = any other company, or a company that is both shipper and consignee → every rate
   */
  get rateSide(): '' | 'S' | 'B' {
    if (!this.isSelling || !this.bill?.bookingId) return '';
    const name = `${this.bill.billToName || ''}`.trim().toUpperCase();
    if (!name) return '';
    const p = this.bookingParties.find(x => x.name === name);
    const roles = p ? (p.roles || [p.role]) : [];
    const buyer = roles.includes('CONSIGNEE'), seller = roles.includes('SHIPPER');
    if (buyer && !seller) return 'B';
    if (seller && !buyer) return 'S';
    return '';
  }
  /** Payable By on a rate: S (seller) or B (buyer); older A / C lines count as B */
  private payOf(r: any) { return `${r?.payableBy || 'S'}`.trim().toUpperCase() === 'S' ? 'S' : 'B'; }
  /** Booking Rates shown for this Bill To (see rateSide) */
  get shownRates(): any[] { const side = this.rateSide; return side ? this.bookingRates.filter(r => this.payOf(r) === side) : this.bookingRates; }
  get hiddenRateCount() { return this.bookingRates.length - this.shownRates.length; }

  // tick boxes + down arrow (only the rates shown for this Bill To)
  get pickedRates(): any[] { return this.shownRates.filter(r => r.picked); }
  get allRatesPicked() { return this.shownRates.length > 0 && this.shownRates.every(r => r.picked); }
  pickAllRates(on: boolean) { this.shownRates.forEach(r => r.picked = on); }
  movePickedToItems() { this.pickedRates.forEach(r => this.moveToItems(r)); }

  // drag & drop between the two tables
  dragStart(ev: DragEvent, from: 'RATES' | 'ITEMS', row: any) {
    if (!this.isDraft) { ev.preventDefault(); return; }
    this.dragFrom = from; this.dragRow = row;
    try { ev.dataTransfer?.setData('text/plain', from); if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move'; } catch { }
  }
  dragEnd() { this.dragFrom = null; this.dragRow = null; }
  allowDrop(ev: DragEvent, from: 'RATES' | 'ITEMS') { if (this.dragFrom === from) ev.preventDefault(); }
  dropToItems(ev: DragEvent) { ev.preventDefault(); if (this.dragFrom === 'RATES') this.moveToItems(this.dragRow); this.dragEnd(); }
  dropToRates(ev: DragEvent) {
    ev.preventDefault();
    if (this.dragFrom === 'ITEMS') { const i = this.bill.items.indexOf(this.dragRow); if (i >= 0 && this.dragRow.source) this.removeLine(i); }
    this.dragEnd();
  }

  getRatesFromQuotation() {
    if (!this.quotationId) { this.api.solidErrorMessage('This booking is not linked to a quotation'); return; }
    this.api.post('expBooking/getRatesFromQuotation', { quotationId: this.quotationId }).subscribe({
      next: (r: any) => {
        const list = r?.data?.sellingCharges || [];
        if (!list.length) { this.api.solidErrorMessage('No rates on the quotation'); return; }
        list.forEach((c: any) => this.bill.items.push(calcItem({ chargeType: c.chargeType, noOfUnits: c.noOfUnits || 1, ratePerUnit: c.ratePerUnit,
          unit: c.unit, currency: c.currency, exchangeRate: c.exchangeRate, taxPct: c.taxPct, remarks: '' })));
        this.recalc(); this.api.successMessage(`${list.length} rate(s) added from the quotation`);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not fetch quotation rates'),
    });
  }
  comingSoon() { this.api.solidErrorMessage('Coming soon.'); }

  // ==========================================================
  // GET RATES FROM CONTRACT  (Export → Contract / Import → Contract IMP)
  //   Sales bill → the contract's selling rate, purchase bill → its buying rate.
  //   Whose contract: the Bill To company by default; any company on the booking can be picked.
  // ==========================================================
  private _contractRates?: ContractRates;
  get contractRates(): ContractRates { return this._contractRates ??= new ContractRates(this.api); }
  contractNote = contractNote;
  discountPct = discountPct;
  chargeTypes: any[] = [];                 // for the standard rate (Default Rate) a discount is shown against
  ctrCompany = '';
  ctrLines: any[] = [];
  ctrExRates: Record<string, number> = {};
  ctrLoading = false;

  /** companies offered in the popup: Bill To first, then the booking's parties */
  get ctrCompanies(): string[] {
    const list = [this.bill?.billToName, ...this.bookingParties.map(p => p.name), this.printInfo?.bookingParty]
      .map(n => `${n || ''}`.trim().toUpperCase()).filter(Boolean);
    return Array.from(new Set(list));
  }
  get ctrDate(): string {
    return `${this.printInfo?.bookingDate || this.bill?.bookingDate || this.bill?.billDate || new Date().toISOString()}`.slice(0, 10);
  }
  get ctrShipmentType(): string { return this.printInfo?.shipmentType || this.bill?.shipmentType || ''; }

  openContractRates() {
    if (!this.isDraft) { this.api.solidErrorMessage('Only a draft bill can be changed'); return; }
    this.ctrCompany = this.ctrCompanies[0] || '';
    if (!this.ctrCompany) { this.api.solidErrorMessage('Pick the Bill To company first'); return; }
    if (!this.chargeTypes.length) this.api.post('expChargeType/getChargeTypes', {}).subscribe({ next: (r: any) => this.chargeTypes = r?.data || [], error: () => {} });
    this.contractRates.clear();
    this.loadContractLines();
    $('#billContractModal').modal('show');
  }
  closeContractRates() { $('#billContractModal').modal('hide'); this.ctrLines = []; }

  /** containers of this type on the booking ("2*40 HC, 1*20 GP") — 0 when the booking has none of that type */
  private containerQty(type: string): number {
    const k = (t: any) => `${t || ''}`.replace(/\s+/g, '').toUpperCase();
    const noc = `${this.printInfo?.noOfContainer || ''}`.split(',').map(p => p.trim()).filter(Boolean).map(p => {
      const m = p.match(/^(\d+)\s*(?:[*xX×]\s*(.+))?$/);
      return m ? { n: +m[1], type: k(m[2]) } : null;
    }).filter(Boolean) as { n: number; type: string }[];
    if (!noc.length) return type ? -1 : 1;              // unknown → 1 unit, not flagged
    return (type ? noc.filter(r => r.type === k(type)) : noc).reduce((s, r) => s + r.n, 0);
  }

  async loadContractLines() {
    this.ctrLines = [];
    if (!this.ctrCompany) return;
    this.ctrLoading = true;
    const lines = await this.contractRates.lines({
      company: this.ctrCompany, shipmentType: this.ctrShipmentType,
      originPort: this.printInfo?.originPort, destinationPort: this.printInfo?.destinationPort, date: this.ctrDate,
    });
    this.ctrLoading = false;
    const have = new Set((this.bill?.items || []).map((i: any) => `${i.chargeType}|${i.contractNo || ''}`));
    this.ctrLines = lines.map(l => {
      const rate = this.isSelling ? +l.sellingRate || 0 : +l.buyingRate || 0;
      const isCont = `${l.unit || ''}`.toUpperCase() === 'CONTAINER';
      const n = isCont ? this.containerQty(l.containerType) : 1;
      const inShipment = n !== 0;
      const already = have.has(`${l.chargeType}|${l.contractNo}`);
      return { ...l, rate, qty: n > 0 ? n : 1, inShipment, already, pick: rate > 0 && inShipment && !already };
    });
    this.ctrCurrencies.forEach(cur => {
      if (this.ctrExRates[cur]) return;
      const used = (this.bill?.items || []).find((i: any) => i.currency === cur && +i.exchangeRate > 1);
      this.ctrExRates[cur] = used ? +used.exchangeRate : 0;
    });
  }

  get ctrCurrencies(): string[] {
    return Array.from(new Set(this.ctrLines.filter(l => l.pick).map(l => `${l.currency || 'INR'}`.toUpperCase()).filter(c => c !== 'INR')));
  }
  get ctrPicked(): number { return this.ctrLines.filter(l => l.pick).length; }
  get ctrAllPicked(): boolean { return this.ctrLines.length > 0 && this.ctrLines.every(l => l.pick); }
  ctrToggleAll(on: boolean) { this.ctrLines.forEach(l => l.pick = on && l.rate > 0); }
  stdRateOf(name: string): number { return +(this.chargeTypes.find(t => t.chargeName === name)?.defaultRate || 0); }

  addContractLines() {
    const picked = this.ctrLines.filter(l => l.pick);
    if (!picked.length) { this.api.solidErrorMessage('Tick at least one rate line'); return; }
    const missing = this.ctrCurrencies.filter(c => !(+this.ctrExRates[c] > 0));
    if (missing.length) { this.api.solidErrorMessage(`Enter the exchange rate for ${missing.join(', ')}`); return; }
    if (picked.some(l => !(+l.qty > 0))) { this.api.solidErrorMessage('Enter No Of Units for every ticked line'); return; }
    picked.forEach(l => {
      const cur = `${l.currency || 'INR'}`.toUpperCase();
      const it: any = {
        chargeType: l.chargeType, noOfUnits: +l.qty, ratePerUnit: +l.rate, unit: l.unit || '', currency: cur,
        exchangeRate: cur === 'INR' ? 1 : +this.ctrExRates[cur], taxPct: l.gst ? (+l.gstPer || 0) : 0,
        remarks: [l.containerType, l.remarks].filter(Boolean).join(' · '),
      };
      markLine(it, l, +l.rate, this.stdRateOf(l.chargeType));
      this.bill.items.push(calcItem(it));
    });
    this.recalc();
    this.api.successMessage(`${picked.length} contract rate line${picked.length === 1 ? '' : 's'} added — click Save to keep them`);
    this.closeContractRates();
  }

  // ==========================================================
  // SAVE AS CONTRACT  — the Bill Items become a new contract for the Bill To company
  //   sales bill → contract selling rates, purchase bill → contract buying rates
  // ==========================================================
  sac: any = {};
  sacSaving = false;

  openSaveAsContract() {
    const items = (this.bill?.items || []).filter((i: any) => `${i.chargeType || ''}`.trim() && +i.ratePerUnit > 0);
    if (!items.length) { this.api.solidErrorMessage('Add bill items with a charge type and rate first'); return; }
    const from = new Date().toISOString().slice(0, 10);
    const to = new Date(from); to.setMonth(to.getMonth() + 3); to.setDate(to.getDate() - 1);
    const company = `${this.isSelling ? this.bill.billToName : this.ctrCompanies.find(c => c !== `${this.bill.billFromName || ''}`.toUpperCase()) || ''}`.toUpperCase();
    this.sac = {
      contractName: `${company || 'CUSTOMER'} RATES`.slice(0, 120), company,
      shipmentType: this.ctrShipmentType, originPort: this.printInfo?.originPort || '', destinationPort: this.printInfo?.destinationPort || '',
      validFrom: from, validTo: to.toISOString().slice(0, 10), remarks: `From bill ${this.bill.billNo || '(draft)'} · booking ${this.bill.bookingNo || '-'}`,
      lines: items.map((i: any) => ({
        chargeType: `${i.chargeType}`.toUpperCase(), chargeDescription: `${i.chargeType}`.toUpperCase(), unit: i.unit || '',
        containerType: '', currency: i.currency || 'INR',
        sellingRate: this.isSelling ? +i.ratePerUnit : 0, buyingRate: this.isSelling ? 0 : +i.ratePerUnit,
        gst: +i.taxPct > 0, gstPer: +i.taxPct || 0, remarks: '', pick: true,
      })),
    };
    $('#billSaveContractModal').modal('show');
  }
  closeSaveAsContract() { $('#billSaveContractModal').modal('hide'); }
  sacPeriod(months: number) {
    if (!this.sac.validFrom) return;
    const to = new Date(this.sac.validFrom); to.setMonth(to.getMonth() + months); to.setDate(to.getDate() - 1);
    this.sac.validTo = to.toISOString().slice(0, 10);
  }
  get sacPicked(): number { return (this.sac.lines || []).filter((l: any) => l.pick).length; }
  saveAsContract() {
    const s = this.sac;
    if (!`${s.contractName || ''}`.trim()) { this.api.solidErrorMessage('Enter the contract name'); return; }
    if (!s.validFrom || !s.validTo || s.validTo < s.validFrom) { this.api.solidErrorMessage('Check Valid From / Valid To'); return; }
    const lines = s.lines.filter((l: any) => l.pick).map(({ pick, ...l }: any) => l);
    if (!lines.length) { this.api.solidErrorMessage('Tick at least one line'); return; }
    if (this.sacSaving) return;
    this.sacSaving = true;
    this.api.post('expContract/createContract', { ...s, lines }).subscribe({
      next: (r: any) => {
        this.sacSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save the contract'); return; }
        this.api.successMessage(r.message || 'Contract saved');
        this.closeSaveAsContract();
      },
      error: (e: any) => { this.sacSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Could not save the contract'); },
    });
  }

  historyError = '';
  loadHistory() {
    this.history = []; this.historyError = '';
    this.api.post('expBill/getHistory', { id: this.bill.id }).subscribe({
      next: (r: any) => { this.history = r?.data || []; if (r?.status !== 1) this.historyError = r?.message || 'Could not load history'; },
      error: (e: any) => { this.historyError = e?.error?.message ? `${e.error.message}${e.error.error ? ' — ' + e.error.error : ''}` : `Could not load history (${e?.status || 'no response'})`; },
    });
  }

  recalc() { if (this.bill) calcBill(this.bill); }
  /** why this bill has CGST + SGST or IGST (hover text next to the GST total) */
  get gstRule(): string {
    const b = this.bill || {};
    const from = gstStateCode(b.billFromGstin), to = gstStateCode(b.billToGstin);
    if (from && to) return from === to ? `Same state (GSTIN ${from} = ${to}) → CGST + SGST` : `Different states (GSTIN ${from} → ${to}) → IGST`;
    return isIntraState(b) ? `Place of Supply is ${b.placeOfSupply} (our state) → CGST + SGST` : `Place of Supply ${b.placeOfSupply || 'not set'} is another state / country → IGST`;
  }
  recalcLine(it: any) { calcItem(it); this.recalc(); }
  addLine() { this.bill.items.push(calcItem({ chargeType: '', noOfUnits: 1, ratePerUnit: 0, currency: 'INR', exchangeRate: 1, taxPct: 18 })); this.recalc(); }
  /** a line that came from the booking goes back to Booking Rates; a manual line is just removed */
  removeLine(i: number) {
    const [it] = this.bill.items.splice(i, 1);
    if (it?.source && it.source.set !== 'PURCHASE_BILL') this.bookingRates = [...this.bookingRates, calcItem({ ...it, picked: false })];
    this.recalc();
  }

  /**
   * Bill To / Delivery To list: only the companies used in this booking (Shipper, Consignee, Liner, CHA,
   * CFS …), each tagged with its role. Tick 3Rd Party to bill a company that is not on the booking.
   */
  private _partyOpts: any[] = []; private _partyKey = '';
  private get bookingCompanies(): any[] {
    const key = `${this.companies.length}|${this.bookingParties.map(p => p.name).join(',')}`;
    if (key === this._partyKey) return this._partyOpts;
    this._partyKey = key;
    this._partyOpts = this.bookingParties.map(p => {
      const c = this.companies.find(x => x.id === p.companyId) || this.companies.find(x => x.companyName === p.name);
      return { ...(c || { id: null, companyName: p.name, branches: [] }), companyTypes: p.roles || [p.role] };
    });
    return this._partyOpts;
  }
  private partyOptions(third: boolean) {
    // no booking (manual bill) or 3Rd Party ticked → every company
    return third || !this.bill?.bookingId || !this.bookingParties.length ? this.companies : this.bookingCompanies;
  }
  get billToOptions() { return this.partyOptions(!!this.bill?.billToThirdParty); }
  get deliveryToOptions() { return this.partyOptions(!!this.bill?.deliveryToThirdParty); }
  get billToContacts(): string[] {
    const list = (this.billToCompany?.branches || []).map((b: any) => b.contactPerson).filter(Boolean);
    const all = [...new Set<string>(list)];
    return this.bill?.billToContact && !all.includes(this.bill.billToContact) ? [this.bill.billToContact, ...all] : all;
  }
  get deliveryCompany() { return this.companies.find(c => c.id === this.bill?.deliveryToCompanyId) || this.companies.find(c => c.companyName === this.bill?.deliveryToName) || null; }
  get deliveryBranches(): string[] {
    const list = (this.deliveryCompany?.branches || []).map((b: any) => b.city);
    return this.bill?.deliveryToBranch && !list.includes(this.bill.deliveryToBranch) ? [this.bill.deliveryToBranch, ...list] : list;
  }
  onDeliveryPicked(c: any) {
    if (!c) { this.bill.deliveryToCompanyId = null; return; }
    this.bill.deliveryToCompanyId = c.id; this.bill.deliveryToName = c.companyName;
    const br = (c.branches || []).find((b: any) => b.isDefault) || (c.branches || [])[0];
    this.applyDeliveryBranch(br?.city || '');
  }
  applyDeliveryBranch(city: string) {
    this.bill.deliveryToBranch = city;
    const br = this.deliveryCompany?.branches.find((b: any) => b.city === city);
    if (br) this.bill.deliveryToAddress = br.address || '';
  }

  /**
   * Sales bill type from the Bill To company: Domestic → Tax Invoice, Overseas → Bill of Supply.
   * Only switches between those two (an SEZ Invoice or other type picked by hand is kept).
   */
  private setBillTypeFor(c: any) {
    if (!this.isSelling || !c) return;
    if (this.bill.billType && !['Tax Invoice', 'Bill of Supply'].includes(this.bill.billType)) return;
    const t = `${c.companyCategory || ''}`.toUpperCase() === 'OVERSEAS' ? 'Bill of Supply' : 'Tax Invoice';
    if (this.bill.billType !== t) { this.bill.billType = t; this.api.successMessage(`Bill Type set to ${t} (${t === 'Bill of Supply' ? 'overseas' : 'domestic'} company)`); }
  }

  /** Bill To picked from Company Master → branch list + address / GSTIN / state */
  get billToCompany() { return this.companies.find(c => c.id === this.bill?.billToCompanyId) || this.companies.find(c => c.companyName === this.bill?.billToName) || null; }
  get billToBranches(): string[] {
    const c = this.billToCompany; const list = c ? c.branches.map((b: any) => b.city) : [];
    return this.bill?.billToBranch && !list.includes(this.bill.billToBranch) ? [this.bill.billToBranch, ...list] : list;
  }
  onBillToPicked(c: any) {
    if (!c) { this.bill.billToCompanyId = null; return; }
    this.bill.billToCompanyId = c.id;
    this.bill.billToName = c.companyName;
    this.setBillTypeFor(c);
    const br = (c.branches || []).find((b: any) => b.isDefault) || (c.branches || [])[0];
    if (br) this.applyBranch(br.city);
    if (!this.bill.billToContact && br?.contactPerson) this.bill.billToContact = br.contactPerson;
    if (!this.bill.deliveryToName) { this.bill.deliveryToName = c.companyName; this.bill.deliveryToBranch = this.bill.billToBranch; this.bill.deliveryToAddress = this.bill.billToAddress; }
  }
  applyBranch(city: string) {
    this.bill.billToBranch = city;
    const br = this.billToCompany?.branches.find((b: any) => b.city === city);
    if (br) {
      this.bill.billToAddress = br.address || ''; this.bill.billToGstin = br.gstin || ''; this.bill.billToState = br.state || '';
      if (this.isSelling && br.state) this.bill.placeOfSupply = br.state;
    }
    this.recalc();
  }
  /** purchase bills: vendor picked */
  onVendorPicked(c: any) {
    if (!c) return;
    this.bill.billFromName = c.companyName;
    const br = c.branches.find((b: any) => b.isDefault) || c.branches[0];
    if (br) { this.bill.billFromAddress = br.address || ''; this.bill.billFromGstin = br.gstin || ''; }
  }

  private payload() {
    const b = this.bill;
    return { ...b, items: b.items.map(({ chargeType, noOfUnits, ratePerUnit, unit, currency, exchangeRate, taxPct, remarks, source, payableBy }: any) =>
      ({ chargeType, noOfUnits, ratePerUnit, unit, currency, exchangeRate, taxPct, remarks, source, payableBy })) };
  }

  save(after?: () => void) {
    const b = this.bill;
    if (!b.items.length) { this.api.solidErrorMessage('Add at least one bill line'); return; }
    if (b.items.some((i: any) => !`${i.chargeType || ''}`.trim())) { this.api.solidErrorMessage('Every line needs a Charge Type'); return; }
    if (this.isSelling && !`${b.billToName || ''}`.trim()) { this.api.solidErrorMessage('Bill To is required'); return; }
    if (!this.isSelling && !`${b.billFromName || ''}`.trim()) { this.api.solidErrorMessage('Vendor is required'); return; }
    this.isSaving = true;
    this.api.post('expBill/update', this.payload()).subscribe({
      next: (r: any) => {
        this.isSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save'); return; }
        this.load(true);
        // Save on its own → done, close the popup; save before Finalise / Print → carry on in the popup
        this.openedEmpty = false;
        if (!after) { this.api.successMessage('Bill saved'); this.closeBill(); return; }
        this.bill = this.prepBill(r.data);
        this.loadHistory(); this.loadBookingRates();
        after();
      },
      error: (e: any) => { this.isSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Could not save'); }
    });
  }

  /** save the draft, then give it its bill number */
  finalize() {
    this.save(() => {
      this.isSaving = true;
      this.api.post('expBill/finalize', { id: this.bill.id }).subscribe({
        next: (r: any) => {
          this.isSaving = false;
          if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not finalise'); return; }
          this.bill = this.prepBill(r.data);
          this.api.successMessage(r.message); this.loadHistory(); this.load(true);
        },
        error: (e: any) => { this.isSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Could not finalise'); }
      });
    });
  }

  // ── Back to Draft: a final / printed bill becomes editable again (keeps its bill no) ──
  revertReason = '';
  openRevert() { this.revertReason = ''; $('#billRevertModal').modal('show'); }
  closeRevert() { $('#billRevertModal').modal('hide'); }
  confirmRevert() {
    if (!this.revertReason.trim()) { this.api.solidErrorMessage('Enter the reason for editing the bill'); return; }
    this.api.post('expBill/revertToDraft', { id: this.bill.id, reason: this.revertReason.trim() }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not change the bill'); return; }
        this.closeRevert();
        this.bill = this.prepBill(r.data);
        this.openedEmpty = false;
        this.api.successMessage(r.message); this.loadHistory(); this.loadBookingRates(); this.load(true);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not change the bill'),
    });
  }

  openCancel() { this.cancelReason = ''; $('#billCancelModal').modal('show'); }
  closeCancel() { $('#billCancelModal').modal('hide'); }
  confirmCancel() {
    if (!this.cancelReason.trim()) { this.api.solidErrorMessage('Enter the reason for cancelling'); return; }
    this.api.post('expBill/cancel', { id: this.bill.id, reason: this.cancelReason }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not cancel'); return; }
        this.closeCancel();
        this.bill = this.prepBill(r.data);
        this.api.successMessage('Bill cancelled — its booking lines can be billed again'); this.loadHistory(); this.load(true);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not cancel'),
    });
  }

  deleteDraft() {
    this.api.post('expBill/delete', { id: this.bill.id }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not delete'); return; }
        this.api.successMessage('Draft bill deleted'); this.closeBill(); this.load(true);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not delete'),
    });
  }

  openBooking() {
    const no = this.bill?.bookingNo;   // read before the popup is cleared
    this.closeBillByUser();
    this.router.navigate([this.isImport ? '/imp-booking' : '/exp-booking'], { queryParams: no ? { bookingNo: no } : {} });
  }

  // ==========================================================
  // PRINT — logistics invoice layout (no logo)
  //   draft bill → PROFORMA       final / printed → bill type (TAX INVOICE …)
  // ==========================================================
  printRow(row: any) { this.openBill(row, true); }

  /** our letterhead, bank accounts and registration numbers printed on every bill */
  readonly OWN_PRINT = {
    name: 'Logistics Shipping Service Private Limited',
    address: ['No 12, Harbour View Road,', 'Ambattur Industrial Estate,Chennai', 'Tamil Nadu, India - 600 058'],
    contact: ['Tel +91.44.4000 0000', 'accounts@logistics.org', 'www.logistics.org'],
    accountName: 'LOGISTICS SHIPPING SERVICE PRIVATE LIMITED',
    pan: 'AAACL1234A', tan: 'CHEL12345A', cin: 'U63090TN2020PTC123456', lut: 'AD3300000000001', gstin: '33AAACL1234A1Z5',
  };
  /** bank details by Bank Account + bill currency — add the other accounts here */
  readonly BANK_DETAILS: { [bank: string]: { [cur: string]: string[] } } = {
    'YES BANK': {
      USD: ['Bank Name : YES BANK - USD', 'A/C No : 000000000000001', 'Address : YES BANK', 'ANNA NAGAR, CHENNAI', 'IFSC: YESB0000001', 'SWIFT CODE : YESBINBB001'],
      INR: ['Bank Name : YES BANK - INR', 'A/C No : 000000000000002', 'Address : YES BANK', 'ANNA NAGAR, CHENNAI', 'IFSC: YESB0000001'],
    },
  };
  readonly TERMS = [
    'All payments should be drawn in favour of ’Logistics Shipping Service Private Limited’.',
    'Any discrepancy in the invoice must be brought to our notice within 7days from the date of issuance',
    'All bank charges applicable to remitters account. Interest at the rate of 24% if bills are not paid with in 10 days. In case of cheque dishonor, finance charges of 2% per month (or part thereof) subject to minimum of INR 12,500/',
    'This invoice is subject to Chennai Jurisdiction',
  ];

  /** 1212.48 USD → "DOLLARS ONE THOUSAND TWO HUNDRED AND TWELVE AND FORTY EIGHT CENTS ONLY" */
  private fcWords(value: number, cur: string) {
    const names: any = { USD: ['DOLLARS', 'CENTS'], EUR: ['EUROS', 'CENTS'], GBP: ['POUNDS', 'PENCE'], AED: ['DIRHAMS', 'FILS'], SGD: ['DOLLARS', 'CENTS'] };
    const [main, sub] = names[cur] || [cur, 'CENTS'];
    const n = Math.round(Math.abs(+value || 0) * 100), whole = Math.floor(n / 100), cents = n % 100;
    const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE',
      'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
    const two = (x: number) => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`;
    const three = (x: number) => { const h = Math.floor(x / 100), r = x % 100; return [h ? `${ones[h]} HUNDRED` : '', r ? `${h ? 'AND ' : ''}${two(r)}` : ''].filter(Boolean).join(' '); };
    const words = (x: number) => {
      if (!x) return 'ZERO';
      const parts: string[] = [];
      [[1e9, 'BILLION'], [1e6, 'MILLION'], [1e3, 'THOUSAND']].forEach(([v, w]: any) => { if (x >= v) { parts.push(`${three(Math.floor(x / v))} ${w}`); x %= v; } });
      if (x) parts.push(three(x));
      return parts.join(' ');
    };
    return `${main} ${words(whole)}${cents ? ` AND ${two(cents)} ${sub}` : ''} ONLY`;
  }

  /** History tab: who opened / printed this bill (same person + action within 10 min is logged once) */
  private logView(action: 'VIEW' | 'PRINT', note = '') {
    const id = this.bill?.id;
    if (!id) return;
    this.api.post('log/view', { module: 'EXP_BILL', recordId: id, action, note }).subscribe({
      next: (r: any) => { if (r?.logged && this.bill?.id === id) this.loadHistory(); }, error: () => {},
    });
  }

  /** History tab: badge colour per action */
  historyClass(a: string) {
    return ({ CREATE: 'bg-success-transparent', UPDATE: 'bg-primary-transparent', VIEW: 'bg-light text-muted', PREVIEW: 'bg-info-transparent',
      PRINT: 'bg-info-transparent', EXPORT_XLS: 'bg-info-transparent', DELETE: 'bg-danger-transparent', CANCEL: 'bg-danger-transparent',
      CONFIRM: 'bg-success-transparent', FINALIZE: 'bg-success-transparent', REVERT: 'bg-warning-transparent' } as any)[a] || 'bg-secondary-transparent';
  }

  print() {
    const b = this.bill;
    if (!b) return;
    this.logView('PRINT', b.billStatus === 'DRAFT_BILL' ? 'Proforma' : (b.billType || 'Tax Invoice'));
    const P = this.OWN_PRINT, info = this.printInfo || {};
    const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const fix = (v: any, d: number) => (+v || 0).toFixed(d);
    const money = (v: any, cur: string) => (+v || 0).toLocaleString(cur === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const dmy = (v: any, sep = '.') => { if (!v) return ''; const d = new Date(v); if (isNaN(d.getTime())) return esc(v); return [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join(sep) + sep + d.getFullYear(); };

    const draft = b.billStatus === 'DRAFT_BILL', cancelled = b.billStatus === 'CANCELLED';
    const purchase = b.billKind === 'PURCHASE';
    const title = draft ? 'PROFORMA' : (purchase ? 'PURCHASE BILL' : (b.billType || 'TAX INVOICE').toUpperCase());

    // bill currency: one foreign currency on every line → that currency, otherwise INR
    const items = b.items || [];
    const curs = [...new Set(items.map((i: any) => i.currency || 'INR'))] as string[];
    const cur = curs.length === 1 && curs[0] !== 'INR' ? curs[0] : 'INR';
    const fc = cur !== 'INR';
    const amt = (i: any) => fc ? i.netFc : i.netLc;
    const taxable = items.reduce((t: number, i: any) => t + (+amt(i) || 0), 0);
    const taxRows: [string, number][] = [];
    if (fc) {
      const tax = b.taxExemption ? 0 : items.reduce((t: number, i: any) => t + (+i.taxFc || 0), 0);
      if (tax) taxRows.push(['GST', tax]);
    } else if (+b.gstAmount) {
      const g = b.gstSplit || {};
      if (g.igst) taxRows.push(['IGST', g.igst]); else { taxRows.push(['CGST', g.cgst]); taxRows.push(['SGST', g.sgst]); }
    }
    let total = fc ? taxable + taxRows.reduce((t, r) => t + r[1], 0) : +b.totalAmount;
    const roundOff = fc ? 0 : Math.round((total - taxable - taxRows.reduce((t, r) => t + r[1], 0)) * 100) / 100;
    total = Math.round(total * 100) / 100;
    const words = fc ? this.fcWords(total, cur) : (b.amountInWords || '');

    const rows = items.map((i: any, n: number) => `<tr>
      <td class="c">${n + 1}</td><td class="l">${esc(i.chargeType)}</td>
      <td class="c">${esc(i.currency)}${!fc && i.currency !== 'INR' ? `<div class="ex">@ ${fix(i.exchangeRate, 2)}</div>` : ''}</td>
      <td class="r">${fix(i.ratePerUnit, 4)}</td><td class="c">${fix(i.noOfUnits, 2)}</td>
      <td class="r">${fix(amt(i), fc ? 3 : 2)}</td></tr>`).join('');
    const filler = Math.max(0, 8 - items.length);
    const sumRows = [
      ...(taxRows.length || roundOff ? [['Taxable Value', taxable] as [string, number]] : []),
      ...taxRows, ...(roundOff ? [['Round Off', roundOff] as [string, number]] : []),
    ].map(([k, v]) => `<tr class="sum"><td colspan="5" class="r k">${k}</td><td class="r">${money(v, cur)}</td></tr>`).join('');

    const partyName = purchase ? b.billFromName : b.billToName;
    const partyAddr = purchase ? b.billFromAddress : b.billToAddress;
    const partyGst = purchase ? b.billFromGstin : b.billToGstin;
    const bank = draft ? [] : (this.BANK_DETAILS[b.bankAccount || 'YES BANK']?.[cur] || (b.bankAccount ? [`Bank Name : ${b.bankAccount}`] : []));
    const L = (k: string, v: any) => `<tr><td class="k">${k}</td><td class="col">:</td><td class="v">${v || ''}</td></tr>`;
    const mbl = esc(b.mblNo) + (b.mblNo && info.mblDate ? ` Dt:${dmy(info.mblDate, '/')}` : '');
    const pkgs = [b.noOfPackages, info.packageType].filter(Boolean).join(' ');
    const gross = info.grossWt ? `${fix(info.grossWt, 3)} ${esc(info.wtUnit || 'KGS')}` : '';
    const vol = [info.volumeCbm ? `${fix(info.volumeCbm, 3)} CBM` : '', info.chargeWt ? `${esc(info.chargeWt)} KGS` : ''].filter(Boolean).join(' / ');

    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) { this.api.solidErrorMessage('Allow pop-ups to print'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(b.billNo || 'PROFORMA')} - ${esc(partyName)}</title><style>
      @page { size: A4; margin: 8mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #000; font-family: 'Times New Roman', Times, serif; font-size: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { border: 1px solid #000; width: 194mm; min-height: 274mm; margin: 0 auto; position: relative; display: flex; flex-direction: column; }
      .cal { font-family: Calibri, Carlito, Arial, sans-serif; }
      .head { display: flex; padding: 8px 16px 2px; min-height: 108px; }
      .head h1 { font-size: 19px; margin: 0 0 4px; font-weight: bold; }
      .addr { display: flex; gap: 34px; font-size: 13.5px; line-height: 1.15; }
      .irn { font-size: 8px; margin-top: 12px; line-height: 1.25; }
      .irn span { display: inline-block; width: 46px; text-align: right; margin-right: 8px; }
      .title { border-top: 1px solid #000; border-bottom: 1px solid #000; text-align: center; font-weight: bold; font-size: 16.5px; padding: 3px 0 2px; letter-spacing: .3px; }
      .info { display: flex; justify-content: space-between; padding: 8px 6px 0 6px; font-size: 12.5px; }
      .info table { border-collapse: collapse; }
      .info td { padding: 1.5px 0; vertical-align: top; }
      .info td.k { white-space: nowrap; padding-right: 6px; } .info td.col { padding-right: 5px; }
      .left { width: 58%; } .left td.k { width: 96px; } .right td.k { width: 112px; }
      .cont { padding: 22px 6px 0; font-size: 12.5px; }
      .grid { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 44px; }
      .grid th { border: 1.5px solid #000; font-size: 13.5px; padding: 6px 4px; font-weight: bold; }
      .grid td { border-left: 1.5px solid #000; border-right: 1.5px solid #000; padding: 4px 4px 9px; font-family: Calibri, Carlito, Arial, sans-serif; font-size: 12.5px; vertical-align: top; }
      .grid td.l { text-align: left; } .grid td.c { text-align: center; } .grid td.r { text-align: right; padding-right: 10px; }
      .grid tr.fill td { height: 24px; }
      .grid tr.last td { border-bottom: 1.5px solid #000; }
      .grid tr.sum td { border: 1.5px solid #000; font-family: 'Times New Roman', Times, serif; font-size: 13.5px; padding: 4px 10px; }
      .grid tr.sum td.k { border-right: 1.5px solid #000; padding-right: 40px; }
      .grid .ex { font-size: 10px; color: #333; }
      .words { border: 1.5px solid #000; border-top: 0; padding: 6px 8px; font-size: 14px; text-transform: uppercase; }
      .terms { padding: 14px 2px 0; font-size: 12.5px; }
      .terms ul { list-style: none; margin: 2px 0 0 26px; padding: 0; font-size: 9px; line-height: 1.2; width: 72%; }
      .foot { display: flex; padding: 0 2px; }
      .foot .bank { display: flex; width: 62%; font-size: 12px; }
      .foot .lbl { width: 68px; display: flex; flex-direction: column; justify-content: space-between; padding: 2px 0 26px; }
      .foot .box { border: 1px solid #000; flex: 1; min-height: 80px; padding: 2px 6px; font-size: 9px; line-height: 1.25; }
      .foot .box.proforma { display: flex; align-items: center; }
      .foot .sign { flex: 1; text-align: right; font-weight: bold; font-size: 13px; white-space: nowrap; display: flex; flex-direction: column; justify-content: space-between; padding: 0 10px 8px 0; margin-top: -22px; }
      .regs { display: grid; grid-template-columns: 146px auto; font-size: 10.5px; padding: 6px 0 8px 70px; line-height: 1.3; }
      .wm { position: absolute; top: 42%; left: 0; right: 0; text-align: center; font-size: 96px; color: rgba(200, 0, 0, .14); transform: rotate(-25deg); pointer-events: none; z-index: 5; letter-spacing: 8px; font-weight: bold; }
    </style></head><body><div class="page">
      ${cancelled ? '<div class="wm">CANCELLED</div>' : (draft ? '<div class="wm">DRAFT</div>' : '')}
      <div class="head"><div>
        <h1>${esc(P.name)}</h1>
        <div class="addr"><div>${P.address.map(esc).join('<br>')}</div><div>${P.contact.map(esc).join('<br>')}</div></div>
        <div class="irn"><div><span>IRN :</span>${draft ? '' : esc(b.irn || '')}</div>
          <div><span>ACK No:</span><b style="display:inline-block;width:190px;font-weight:normal">${draft ? '' : esc(b.ackNo || '')}</b>ACK Date: ${draft ? '' : dmy(b.ackDate, '-')}</div></div>
      </div></div>
      <div class="title">${esc(title)}</div>
      <div class="info">
        <table class="left">
          ${L(purchase ? 'Vendor' : 'Customer', `${esc(partyName)}${partyAddr ? `<div style="white-space:pre-line;font-size:12px;line-height:1.15">${esc(partyAddr)}</div>` : ''}${partyGst ? `<div style="font-size:12px">GSTIN: ${esc(partyGst)}</div>` : ''}`)}
          ${L('Shipper', esc(info.shipper))}${L('Consignee', esc(info.consignee))}
          ${L('Port of Origin', esc(info.portOfOrigin))}${L('Final Destination', esc(info.finalDestination))}
          ${L('Vessel / Voyage', [b.vessel, b.voyageNo].filter(Boolean).map(esc).join(' / '))}
          ${L('Place of Supply', esc(b.placeOfSupply))}${L('Remarks', esc(b.remarks))}
        </table>
        <table class="right">
          ${L('Invoice Number', draft ? '' : esc(b.billNo))}${L('Invoice Date', dmy(b.billDate))}
          ${L('Booking Number', esc(b.bookingNo))}${L('Shipment Type', esc(b.shipmentType))}
          ${L('MBL No', mbl)}${L('HBL No', esc(b.hblNo))}${b.bookingModule === 'IMP' && b.beNo ? L('BE No', esc(b.beNo)) : ''}${L('No of Packages', esc(pkgs))}
          ${L('Gross Weight (Kgs)', gross)}${L('Vol / Char.Weight', vol)}${L('Commodity', esc(info.commodity || b.description))}
          ${purchase && b.vendorInvoiceNo ? L('Vendor Inv No', `${esc(b.vendorInvoiceNo)} ${dmy(b.vendorInvoiceDate)}`) : ''}
        </table>
      </div>
      <div class="cont">Container No / Type : ${esc(b.containerNos)}</div>
      <table class="grid">
        <thead><tr><th style="width:4%">S.<br>No</th><th style="width:37%">Charges Details</th><th style="width:10.5%">Curr</th><th style="width:13.5%">Rate/Unit</th><th style="width:13.5%">Unit</th><th style="width:21.5%">Amount in ${esc(cur)}</th></tr></thead>
        <tbody>${rows}${Array.from({ length: filler }, () => '<tr class="fill"><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('')}
          <tr class="last"><td></td><td></td><td></td><td></td><td></td><td></td></tr>
          ${sumRows}
          <tr class="sum"><td colspan="5" class="r k">Total in&nbsp; ${esc(cur)}</td><td class="r">${money(total, cur)}</td></tr>
        </tbody>
      </table>
      <div class="words">${esc(words)}</div>
      <div class="terms">Terms &amp; Conditions<ul class="cal">${this.TERMS.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
      <div class="foot">
        <div class="bank"><div class="lbl"><span>Bank Details</span><span>E.&amp; O.E</span></div>
          <div class="box cal ${draft ? 'proforma' : ''}">${draft ? `A/C Name : ${esc(P.accountName)}` : [`A/C Name : ${P.accountName}`, ...bank].map(esc).join('<br>')}</div></div>
        <div class="sign"><div>For ${esc(P.name)}</div><div>Authorised Signatory</div></div>
      </div>
      <div class="regs cal"><div>PAN No :&nbsp; ${P.pan}</div><div>CIN No :&nbsp; ${P.cin}&nbsp;&nbsp; LUT NO:&nbsp; ${P.lut}</div>
        <div>TAN No :&nbsp; ${P.tan}</div><div>GSTIN :&nbsp;&nbsp; ${P.gstin}</div></div>
    </div>
    <script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
    if (b.billStatus === 'FINAL_BILL') {
      this.api.post('expBill/markPrinted', { id: b.id }).subscribe({ next: (r: any) => { if (r?.data) { this.bill.billStatus = r.data.billStatus; this.load(true); } }, error: () => {} });
    }
  }
}
