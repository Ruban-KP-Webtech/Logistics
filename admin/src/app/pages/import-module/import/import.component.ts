// Import → Booking IMP
//   Built from the Export Booking page. Differences: import shipment types, Bill of Entry tab (instead of
//   Shipping Bill), Arrival Notice popup + print, De-Stuffing / DO / IMP DOCS fields, BE Checklist,
//   bills go to Import → Billing CHA (expBill/* with bookingModule 'IMP'). No Bill of Lading button.

import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, HostListener, ElementRef, ViewChild } from '@angular/core';
import { FormGroup, FormControl, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ApiService } from '../../../services/api/api.service';
import { UNIT_OPTIONS, hasUnit } from '../../../services/units/unit-options';
import { ContractRates, markLine, unmarkLine, contractNote, discountPct } from '../../../services/contract/contract-rates';
import { PortPickerComponent } from '../../../components/port-picker/port-picker.component';
import { BookingPickerComponent } from '../../../components/booking-picker/booking-picker.component';
import { StorageService } from '../../../services/storage/storage.service';
import { environment } from '../../../../environments/environment';
import { ActivatedRoute, Router } from '@angular/router';
import { CompanyFormComponent } from '../../../components/company-form/company-form.component';
import { CompanyPickerComponent } from '../../../components/company-picker/company-picker.component';

declare var $: any;

@Component({
  selector: 'app-import',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, CompanyFormComponent, CompanyPickerComponent, PortPickerComponent, BookingPickerComponent],
  templateUrl: './import.component.html',
  styleUrl: './import.component.scss'
})
export class ImportComponent implements OnInit, OnDestroy {

  private searchTimer: any = null;
  private delay = 400;

  booking: FormGroup = new FormGroup({});
  bookings: any[] = [];
  config: any = {};

  isLoading = true;
  isSaving = false;

  // ── grids ──────────────────────────────────────────────
  invoices: any[] = [];
  billOfEntries: any[] = [];   // Bill of Entry tab
  containers: any[] = [];
  packageLines: any[] = [];     // CBM / package detail lines (saved with the booking)
  cbmRows: any[] = [];          // working copy while the CBM popup is open
  transports: any[] = [];
  transShipments: any[] = [];
  internalDocs: any[] = [];
  customerDocs: any[] = [];
  emails: any[] = [];
  history: any[] = [];

  chEdit: any = {};
  chEditIndex = -1;

  // ── rate: FFR/CHA × SELLING/PURCHASE/PROVISIONAL ───────
  rateParty: 'FFR' | 'CHA' = 'FFR';
  rateTab: 'SELLING' | 'PURCHASE' | 'PROVISIONAL' = 'SELLING';
  invoiceMandatoryTypes: string[] = [];   // Rate tab → Invoices Mandatory (multi-select)
  chargeSets: any = {
    FFR: { SELLING: [], PURCHASE: [], PROVISIONAL: [] },
    CHA: { SELLING: [], PURCHASE: [], PROVISIONAL: [] },
  };
  get charges(): any[] { return this.chargeSets[this.rateParty][this.rateTab]; }

  docTab: 'INTERNAL' | 'CUSTOMER' = 'INTERNAL';

  // ── nested modal working copies ────────────────────────
  beEdit: any = {};
  beEditIndex = -1;
  contEdit: any = {};
  contEditIndex = -1;

  // ── delete state ───────────────────────────────────────
  deleteId: any = null;
  selectedIds: Set<number> = new Set<number>();
  deleteIds: number[] = [];

  // ── masters / options ──────────────────────────────────
  // Import shipment types (fixed). Values match the charge-type codes (Masters → Export Charge Types → Shipment Types).
  shipmentTypes: { value: string; label: string }[] = [
    { value: 'IMP_SEA_FCL',          label: 'IMP SEA FCL' },
    { value: 'IMP_SEA_LCL',          label: 'IMP SEA LCL' },
    { value: 'IMP_AIR',              label: 'IMP AIR' },
    { value: 'IMP_OTHERS',           label: 'IMP OTHERS' },
    { value: 'IMP_BREAKBULK',        label: 'IMP BREAK BULK' },
    { value: 'IMP_EXBOND',           label: 'IMP EXBOND' },
    { value: 'CROSSCOUNTRY_IMP_FCL', label: 'CROSS COUNTRY IMP FCL' },
    { value: 'CROSSCOUNTRY_IMP_LCL', label: 'CROSS COUNTRY IMP LCL' },
    { value: 'CROSSCOUNTRY_IMP_AIR', label: 'CROSS COUNTRY IMP AIR' },
  ];
  cargoTypes: string[] = [];
  packageTypes: string[] = [];
  salesContacts: string[] = [];
  branches: string[] = [];
  vessels: any[] = [];          // [{ id, vesselCode, vesselName, vesselImo, liner, description }]
  vesselEdit: any = {};
  isSavingVessel = false;
  containerTypes: string[] = [
    '20 GP', '40 GP', '20 HC', '40 HC', '20 FR', '40 FR', '20 OT', '40 OT',
    '20 REF', '40 REF', '45 FT', '20 TK', '40 TK', 'FLEXI TANK', 'ISO TANK', '20 HD',
  ];
  cfsList: string[] = [];
  clearanceStaffList: string[] = [];
  placesOfLoading: string[] = [];
  poNumbers: string[] = [];

  companyTypes = ['SHIPPER', 'CONSIGNEE', 'AGENT', 'LINER'];
  bookingStatuses = ['DRAFT', 'CONFIRMED', 'CLOSED', 'CANCELLED'];
  wtUnits = ['KGS', 'LBS', 'TON'];
  currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  contractTypes = ['FOB', 'CIF', 'CFR', 'EXW', 'DAP', 'DDP'];
  billStatuses = ['DRAFT_BILL', 'FINAL_BILL', 'CANCELLED'];
  payableByOptions = ['S', 'B'];        // Shipper / Consignee / Agent
  invoiceTypes = [
    'CREDIT INCOME', 'DOMESTIC CREDIT NOTE', 'DOMESTIC DEBIT NOTE', 'OVERSEAS BILL',
    'OVERSEAS CREDIT NOTE', 'TAX INVOICE', 'BILL OF SUPPLY', 'SEZ INVOICE',
  ];
  invTypeOpen = false;
  invTypeSearch = '';
  unitOptions = UNIT_OPTIONS;          // charge Unit dropdowns (Rate tab)
  hasUnit = hasUnit;
  lengthUnits = ['CM', 'INCH', 'MTR', 'FT'];
  areaUnits = ['SQMT', 'SQFT', 'SQCM'];
  stuffingTypes = ['FACTORY', 'DPD', 'CFS'];
  deStuffingTypes = ['CFS', 'DPD', 'ICD', 'FACTORY'];
  blTypes = ['DIRECT', 'HOUSE', 'PART', 'SWITCH'];
  consolModes = ['CY/CY', 'CY/CFS', 'CFS/CY', 'CFS/CFS'];
  ownershipTypes = ['LEASED', 'OWNED',];
  clearanceTypes = ['FACTORY', 'DPD', 'CFS'];
  examMarks = ['YES', 'NO', 'WAIVED'];
  attachmentTypes = ['INVOICE', 'INVOICE TYPE', 'BL COPY', 'LEO COPY', 'PACKING LIST', 'BILL OF ENTRY', 'DELIVERY ORDER', 'OTHER'];

  currentUserName = '';
  internalCompanyName = 'LOGISTICS SHIPPING SERVICE PRIVATE LIMITED';

  constructor(private api: ApiService, private storage: StorageService, private host: ElementRef,
              private route: ActivatedRoute, private router: Router) {}

  // ── Invoices Mandatory dropdown (search + select all + clear) ──
  get filteredInvoiceTypes(): string[] {
    const q = this.invTypeSearch.trim().toLowerCase();
    return q ? this.invoiceTypes.filter(t => t.toLowerCase().includes(q)) : this.invoiceTypes;
  }
  get allInvTypesChecked(): boolean {
    const list = this.filteredInvoiceTypes;
    return list.length > 0 && list.every(t => this.invoiceMandatoryTypes.includes(t));
  }
  get invTypeLabel(): string {
    const n = this.invoiceMandatoryTypes.length;
    if (!n) return 'Select Invoice Type';
    return n <= 2 ? this.invoiceMandatoryTypes.join(', ') : `${n} selected`;
  }
  toggleInvType(t: string) {
    const i = this.invoiceMandatoryTypes.indexOf(t);
    if (i >= 0) this.invoiceMandatoryTypes.splice(i, 1); else this.invoiceMandatoryTypes.push(t);
  }
  toggleAllInvTypes(ev: any) {
    const list = this.filteredInvoiceTypes;
    this.invoiceMandatoryTypes = ev.target.checked
      ? [...new Set([...this.invoiceMandatoryTypes, ...list])]
      : this.invoiceMandatoryTypes.filter(t => !list.includes(t));
  }
  clearInvTypes() { this.invoiceMandatoryTypes = []; this.invTypeSearch = ''; }

  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent) {
    const outside = (sel: string) => {
      const box = this.host.nativeElement.querySelector(sel);
      return !box || !box.contains(ev.target as Node);
    };
    if (this.invTypeOpen && outside('.inv-type-dd')) this.invTypeOpen = false;
    if (this.ctStOpen && outside('.ct-st-dd'))       this.ctStOpen = false;
  }

  // ==========================================================
  // INIT
  // ==========================================================
  ngOnInit(): void {
    this.config = {
      limit: 10, currentPage: 1, totalItems: 0,
      bookingNo: '', bookingRef: '', invoiceNo: '', linerBkNo: '', cntrNo: '',
      shipmentType: '', indentNo: '', shipperRef: '', consigneeRef: '',
      sbNo: '', beNo: '', hblHawbNo: '', mblMawbNo: '',
      placeOfReceipt: '', placeOfDelivery: '', companyType: '', template: '',
      status: 'null', dateFrom: '', dateTo: '',
      ataFrom: '', ataTo: '', atdFrom: '', atdTo: ''
    };

    this.currentUserName = this.storage.getUserDetails()?.firstname || 'ADMIN';

    this.initForm();
    this.initCtForm();   // charge-type popup form must exist before the template renders
    this.loadMasters();
    this.loadVessels();
    this.loadChargeTypes();
    this.loadCompanies();
    // opened from Import Billing → "open booking": show that booking in the list
    const bn = this.route.snapshot.queryParamMap.get('bookingNo');
    if (bn) this.config.bookingNo = bn;
    this.loadBookings(true);
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  // ── open-page tabs (services/page-tabs) ──
  /** back on this page from another tab: refresh the list, and reopen the booking that was open — fresh from the server */
  onTabReturn(modalId: string | null) {
    this.loadBookings(false);
    const id = this.booking?.value?.id;
    if (modalId === 'bookingModal' && id) {
      this.fetchBooking(id, (data) => { this.applyBooking(data); this.loadHistory(id); $('#bookingModal').modal('show'); });
    }
  }
  /** small text on this page's tab while a booking is waiting to reopen */
  tabHint() { return this.booking?.value?.bookingNo || ''; }

  // ── shipment type helpers (use in the template to show/hide mode-specific fields) ──
  shipmentTypeLabel(value: string): string {
    return this.shipmentTypes.find(s => s.value === value)?.label || value || '';
  }
  private st(): string { return (this.booking?.value?.shipmentType || '').toUpperCase(); }
  isFcl(): boolean          { return this.st().includes('FCL'); }
  isLcl(): boolean          { return this.st().includes('LCL'); }
  isAir(): boolean          { return this.st().includes('AIR'); }
  isSea(): boolean          { return this.isFcl() || this.isLcl(); }
  isCrossCountry(): boolean { return this.st().startsWith('CROSSCOUNTRY'); }

  loadMasters() {
    this.api.post('master/getMasters', {}).subscribe({
      next: (res: any) => {
        const d = res?.data || {};
        this.cargoTypes         = d.cargoTypes         || [];
        this.packageTypes       = d.packageTypes       || [];
        if ((d.sacCodes || []).length) this.ctSacCodes = d.sacCodes;
        this.salesContacts      = d.salesContacts      || [];
        this.branches           = d.branches           || [];
        this.cfsList            = d.cfsList            || [];
        this.clearanceStaffList = d.salesContacts      || [];   // clearance staff = employees (same list as Sales Contact)
        this.placesOfLoading    = d.placesOfLoading    || ['FACTORY', 'CFS', 'DPD', 'ICD'];
        this.poNumbers          = d.poNumbers          || [];
      },
      error: () => {}
    });
  }

  initForm() {
    const fc = () => new FormControl('');
    this.booking = new FormGroup({
      id: fc(), quotationId: fc(), invoiceNo: fc(),   // invoiceNo = comma list from the Commercial Invoice tab

      // header strip
      shipmentType: fc(), bookingNo: fc(), bookingDate: fc(),
      bookingStatus: new FormControl('DRAFT'),   // workflow status shown in the header strip
      cancelReason: fc(), cancelledAt: fc(), cancelledBy: fc(),
      chaCompleted: new FormControl(false), chaCompletedAt: fc(), chaCompletedBy: fc(),
      bookingRef: fc(), placeOfReceipt: fc(), originPort: fc(), destinationPort: fc(),
      placeOfDelivery: fc(), bookingParty: fc(), salesContact: fc(), customerCare: fc(),

      // involved parties
      shipper: fc(), shipperBranch: fc(), shipperPo: fc(), shipperRef: fc(),
      consignee: fc(), consigneeBranch: fc(), consigneeRef: fc(),
      forwarder: new FormControl(''), forwarderInternal: new FormControl(true), forwarderRef: fc(),
      customHouseAgent: new FormControl(''), chaInternal: new FormControl(true), customHouseAgentRef: fc(),
      transporter: fc(), transporterRef: fc(),
      pickupLocation: fc(), deliveryLocation: fc(),   // Transport tab
      liner: fc(), linerBranch: fc(),
      coloader: fc(), coloaderBranch: fc(), coloaderRef: fc(),
      notifyParty: fc(), notifyPartyRef: fc(),
      overseasAgent: fc(), overseasAgentRef: fc(),
      containerFreightStation: fc(), refBooking: fc(),
      morePartys: new FormControl(false), icd: new FormControl(false),
      // company master ids of the picked parties (names stay in the fields above)
      shipperId: fc(), consigneeId: fc(), forwarderId: fc(), customHouseAgentId: fc(), transporterId: fc(),
      linerId: fc(), coloaderId: fc(), notifyPartyId: fc(), overseasAgentId: fc(), containerFreightStationId: fc(),

      // vessel / voyage
      vesselName: fc(), voyageNo: fc(), rotationNo: fc(),
      vesselCutOffDate: fc(), cargoCutOff: fc(), vesselArrival: fc(),
      linerBkNo: fc(), linerBkgDate: fc(), agentApprovedDate: fc(),

      // shipment details
      packageDetails: fc(), noOfPackages: fc(), packageType: fc(), cargoType: fc(),
      grossWt: fc(), netWt: fc(), wtUnit: new FormControl('KGS'), volumeCbm: fc(),
      freightPaymentMode: new FormControl('PREPAID'), natureOfContract: fc(), cargoReceivedDate: fc(),
      noOfContainer: fc(), stuffingType: fc(), blType: fc(),
      // import: de-stuffing, invoices, DO / document flags
      deStuffingType: fc(), deStuffingDate: fc(), deStuffingPlace: fc(), noOfInvoice: fc(),
      impDocs: new FormControl(false), linerDo: new FormControl(false), impDo: new FormControl(false), hss: new FormControl(false),
      arrivalNoticeFlag: new FormControl(false),
      consolMode: new FormControl('CY/CY'), isConsol: new FormControl(false), dgCargo: new FormControl(false),

      remarks: fc(), commodity: fc(),

      // description tab
      goodsDescription: fc(), marksAndNos: fc(), sbDetails: fc(), beDetails: fc(),

      // container tab (stuffing panel)
      stuffedBy: fc(), plotYard: fc(), plotValidityDt: fc(), placeOfLoading: fc(),
      fumigationDate: fc(), insuranceDate: fc(), surveyDate: fc(), lashingDate: fc(),

      // BL tab
      hblNo: fc(), hblDate: fc(), mblNo: fc(), mblDate: fc(),
      oblNo: fc(), oblDate: fc(), siReceivedDt: fc(),

      // trans-shipment
      transitDays: fc(), deliveryDate: fc(), amsSubmission: fc(),

      // commercial invoice units
      lengthHeightUnit: new FormControl('CM'), areaUnit: new FormControl('SQMT'),

      // exchange rate panel
      cur1: fc(), cur1Sell: fc(), cur1Buy: fc(),
      cur2: fc(), cur2Sell: fc(), cur2Buy: fc(),
      cur3: fc(), cur3Sell: fc(), cur3Buy: fc(),

      // remarks tab
      internalRemarks: fc(), customerRemarks: fc(),

      // record flag used by the list / recycle bin (1 = open, 0 = closed, 2 = deleted)
      status: new FormControl(1),
    });
  }

  // ==========================================================
  // LIST
  // ==========================================================
  loadBookings(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset };
      Object.keys(this.config).forEach((k) => {
        if (['limit', 'currentPage', 'totalItems', 'status'].includes(k)) return;
        const v = this.config[k];
        if (v !== '' && v !== null && v !== undefined) payload[k] = typeof v === 'string' ? v.trim() : v;
      });
      if (this.config.status !== 'null' && this.config.status !== null && this.config.status !== undefined) {
        payload.status = Number(this.config.status);
      }

      this.api.post('impBooking/getBookings', payload).subscribe({
        next: (res: any) => {
          this.bookings = (res?.data || []).filter((x: any) => x.status == 0 || x.status == 1);
          this.config.totalItems = res?.count ?? 0;
          this.isLoading = false;
        },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, this.delay);
  }

  clearFilters() {
    Object.keys(this.config).forEach((k) => {
      if (['limit', 'currentPage', 'totalItems'].includes(k)) return;
      this.config[k] = k === 'status' ? 'null' : '';
    });
    this.config.currentPage = 1;
    this.loadBookings(true);
  }

  // ==========================================================
  // BOOKING MODAL
  // ==========================================================
  private resetGrids() {
    this.invoices = []; this.billOfEntries = []; this.containers = [];
    this.arrivalNotice = {};
    this.packageLines = [];
    this.transports = []; this.transShipments = []; this.trPage = 1; this.tsPage = 1;
    this.internalDocs = []; this.customerDocs = [];
    this.emails = []; this.history = [];
    this.chargeSets = {
      FFR: { SELLING: [], PURCHASE: [], PROVISIONAL: [] },
      CHA: { SELLING: [], PURCHASE: [], PROVISIONAL: [] },
    };
    this.rateParty = 'FFR';
    this.rateTab = 'SELLING';
    this.docTab = 'INTERNAL';
    this.invoiceMandatoryTypes = [];
    this.purchaseBills = []; this.vouchers = []; this.purchaseSubTab = 'PURCHASE';
    this.invTypeOpen = false; this.invTypeSearch = '';
  }

  openBooking() {
    this.booking.reset();
    this.booking.patchValue({
      bookingStatus: 'DRAFT',
      status: 1,
      wtUnit: 'KGS',
      consolMode: 'CY/CY',
      freightPaymentMode: 'PREPAID',
      lengthHeightUnit: 'CM',
      areaUnit: 'SQMT',
      bookingDate: new Date().toISOString().slice(0, 10),
      forwarderInternal: true,
      chaInternal: true,
      forwarder: this.internalCompanyName,
      customHouseAgent: this.internalCompanyName,
      salesContact: this.currentUserName,
    });
    this.resetGrids();
    $('#bookingModal').modal('show');
  }

  /** list row → load the full record from the server, then fill the modal */
  editBooking(row: any) {
    this.fetchBooking(row?.id, (data) => {
      this.applyBooking(data);
      $('#bookingModal').modal('show');
      this.logView('VIEW');
    });
  }

  /** History tab: who opened / printed this booking (same person + action within 10 min is logged once) */
  private logView(action: 'VIEW' | 'PRINT' | 'PREVIEW', note = '') {
    const id = this.booking.value.id;
    if (!id) return;
    this.api.post('log/view', { module: 'IMP_BOOKING', recordId: id, action, note }).subscribe({
      next: () => this.loadHistory(id), error: () => this.loadHistory(id),
    });
  }

  /** History tab: badge colour per action */
  historyClass(a: string) {
    return ({ CREATE: 'bg-success-transparent', UPDATE: 'bg-primary-transparent', VIEW: 'bg-light text-muted', PREVIEW: 'bg-info-transparent',
      PRINT: 'bg-info-transparent', EXPORT_XLS: 'bg-info-transparent', DELETE: 'bg-danger-transparent', CANCEL: 'bg-danger-transparent',
      CONFIRM: 'bg-success-transparent', FINALIZE: 'bg-success-transparent', REVERT: 'bg-warning-transparent' } as any)[a] || 'bg-secondary-transparent';
  }


  private fetchBooking(id: any, done: (data: any) => void) {
    if (!id) return;
    this.api.post('impBooking/getBooking', { id }).subscribe({
      next: (res: any) => {
        if (res?.status === 1 && res.data) done(res.data);
        else this.api.solidErrorMessage(res?.message || 'Booking not found');
      },
      error: (err: any) => this.api.solidErrorMessage(err?.error?.message || 'Could not load booking'),
    });
  }

  historyError = '';
  loadHistory(id: any) {
    this.history = []; this.historyError = '';
    if (!id) return;
    this.api.post('impBooking/getHistory', { id }).subscribe({
      next: (res: any) => { this.history = res?.data || []; if (res?.status !== 1) this.historyError = res?.message || 'Could not load history'; },
      error: (e: any) => { this.history = []; this.historyError = e?.error?.message ? `${e.error.message}${e.error.error ? ' — ' + e.error.error : ''}` : `Could not load history (${e?.status || 'no response'})`; }
    });
  }

  private applyBooking(data: any) {
    this.resetGrids();
    this.booking.reset({ status: 1, wtUnit: 'KGS', bookingStatus: 'DRAFT', chaCompleted: false });   // no values left over from the last booking
    this.booking.patchValue({ ...data, bookingStatus: data.bookingStatus || 'DRAFT' });

    const arr = (v: any) => (Array.isArray(v) ? [...v] : []);
    this.invoices       = arr(data.invoices);
    this.billOfEntries  = arr(data.billOfEntries);
    this.arrivalNotice  = data.arrivalNotice && typeof data.arrivalNotice === 'object' ? JSON.parse(JSON.stringify(data.arrivalNotice)) : {};
    this.containers     = arr(data.containers);
    this.packageLines   = arr(data.packageLines);
    this.transports     = arr(data.transports);
    this.transShipments = arr(data.transShipments);
    this.internalDocs   = arr(data.internalDocs);
    this.customerDocs   = arr(data.customerDocs);
    this.emails         = arr(data.emails);
    this.history        = arr(data.history);

    this.purchaseBills = arr(data.purchaseBills);
    this.vouchers      = arr(data.vouchers);

    this.invoiceMandatoryTypes = Array.isArray(data.invoiceMandatoryTypes) ? [...data.invoiceMandatoryTypes]
      : (data.invoiceMandatoryType ? [data.invoiceMandatoryType] : []);

    if (data.chargeSets) {
      ['FFR', 'CHA'].forEach((p) => ['SELLING', 'PURCHASE', 'PROVISIONAL'].forEach((t) => {
        this.chargeSets[p][t] = arr(data.chargeSets?.[p]?.[t]);
      }));
    } else {
      // backward-compatible with the old flat shape
      this.chargeSets['FFR']['SELLING']  = arr(data.sellingCharges);
      this.chargeSets['FFR']['PURCHASE'] = arr(data.purchaseCharges);
    }
  }

  closeBooking() {
    $('#bookingModal').modal('hide');
    this.booking.reset();
    this.resetGrids();
  }

  onInternalToggle(which: 'forwarder' | 'cha') {
    const v = this.booking.value;
    if (which === 'forwarder') {
      this.booking.patchValue({ forwarder: v.forwarderInternal ? this.internalCompanyName : '', forwarderId: '' });
    } else {
      this.booking.patchValue({ customHouseAgent: v.chaInternal ? this.internalCompanyName : '', customHouseAgentId: '' });
    }
  }

  // ==========================================================
  // BOOKING FOOTER ACTIONS
  // ==========================================================
  get isEditMode(): boolean { return !!this.booking?.value?.id; }
  get isCancelled(): boolean { return this.booking?.value?.bookingStatus === 'CANCELLED'; }

  /** switch the booking modal to one of its tabs (e.g. '#bk-bl') */
  private showBookingTab(target: string) {
    (document.querySelector(`#bookingModal [data-bs-target="${target}"]`) as HTMLElement | null)?.click();
  }

  // ── Create Bill: Rate tab → Import Billing ──
  billPlan: any[] = [];
  billCreated: any[] = [];
  isBilling = false;

  /**
   * Create Bill: save the booking, then open Import Billing straight on a new draft sales bill.
   * There you choose Seller / Buyer, the Bill To (any company on this booking) and move the rates
   * you want from Booking Rates into Bill Items. Rates already on a bill never show again.
   */
  createBill() {
    if (!this.isEditMode) { this.api.solidErrorMessage('Save the booking first, then create the bill.'); return; }
    if (this.isCancelled) { this.api.solidErrorMessage('Booking is cancelled'); return; }
    this.upsertBooking(() => {
      this.api.post('expBill/newFromBooking', { bookingId: this.booking.value.id, payableBy: 'S', bookingModule: 'IMP' }).subscribe({
        next: (r: any) => {
          if (r?.status !== 1 || !r.data?.id) { this.api.solidErrorMessage(r?.message || 'Could not create the bill'); return; }
          if (r.reused) this.api.successMessage(r.message);
          this.openBilling(r.data);
        },
        error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not create the bill'),
      });
    });
  }

  /** purchase bills (Rate → Purchase entries): preview, then one draft purchase bill per entry */
  createPurchaseBills() {
    if (!this.isEditMode) { this.api.solidErrorMessage('Save the booking first, then create the bill.'); return; }
    if (this.isCancelled) { this.api.solidErrorMessage('Booking is cancelled'); return; }
    this.upsertBooking(() => {
      this.api.post('expBill/createFromBooking', { bookingId: this.booking.value.id, dryRun: true, kind: 'PURCHASE', bookingModule: 'IMP' }).subscribe({
        next: (r: any) => {
          this.billPlan = r?.data || [];
          this.billCreated = [];
          if (!this.billPlan.length) {
            this.api.solidErrorMessage('No purchase bill to make — add purchase bills in Rate → Purchase (ones already billed are skipped).');
            return;
          }
          $('#createBillModal').modal('show');
        },
        error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not prepare the bills'),
      });
    });
  }

  confirmCreateBill() {
    if (this.isBilling) return;
    this.isBilling = true;
    const id = this.booking.value.id;
    this.api.post('expBill/createFromBooking', { bookingId: id, kind: 'PURCHASE', bookingModule: 'IMP' }).subscribe({
      next: (r: any) => {
        this.isBilling = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not create the bills'); return; }
        this.billCreated = r.data || [];
        this.api.successMessage(r.message);
        // reload the booking so the Rate tab shows which lines are billed now
        this.fetchBooking(id, (data) => { this.applyBooking(data); this.loadHistory(id); });
      },
      error: (e: any) => { this.isBilling = false; this.api.solidErrorMessage(e?.error?.message || 'Could not create the bills'); },
    });
  }

  closeCreateBill() { $('#createBillModal').modal('hide'); }

  billChargeNames(b: any): string { return (b?.items || []).map((i: any) => i.chargeType).filter(Boolean).join(' · '); }

  openBilling(bill?: any) {
    this.closeCreateBill();
    $('#bookingModal').modal('hide');
    const qp: any = { bookingNo: this.booking.value.bookingNo };
    if (bill?.id) qp.bill = bill.id;
    this.router.navigate(['/imp-billing'], { queryParams: qp });
  }

  /** a rate line / purchase bill that is already on a live bill can't be changed here */
  isBilledLine(l: any): boolean { return !!l?.billId; }
  billedLabel(l: any): string { return l?.billNo || (l?.billId ? `Draft bill #${l.billId}` : ''); }
  private blockIfBilled(l: any): boolean {
    if (!this.isBilledLine(l)) return false;
    this.api.solidErrorMessage(`This is on ${this.billedLabel(l)} — cancel that bill in Import Billing to change it.`);
    return true;
  }

  /** printable BE checklist: booking header + bills of entry + containers + invoices */
  printBeChecklist() {
    this.logView('PRINT', 'BE Checklist');
    const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const d = (v: any) => v ? new Date(v).toLocaleDateString('en-GB') : '';
    const b = this.booking.value;
    const rows = (list: any[], cols: [string, (x: any) => any][]) => list.length
      ? list.map((x, i) => `<tr><td>${i + 1}</td>${cols.map(([, f]) => `<td>${esc(f(x))}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${cols.length + 1}" class="muted">None</td></tr>`;
    const table = (title: string, list: any[], cols: [string, (x: any) => any][]) => `
      <h4>${title}</h4><table><thead><tr><th>#</th>${cols.map(([h]) => `<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${rows(list, cols)}</tbody></table>`;

    const w = window.open('', '_blank', 'width=1100,height=750');
    if (!w) { this.api.solidErrorMessage('Allow pop-ups to print'); return; }
    w.document.write(`<html><head><title>BE Checklist - ${esc(b.bookingNo || 'New Booking')}</title>
      <style>
        body{font-family:Arial,sans-serif;font-size:12px;padding:20px} h3{margin:0} h4{margin:16px 0 6px}
        .grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px 24px;margin-top:10px}
        .grid div span{display:inline-block;width:120px;color:#555}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #999;padding:5px;text-align:left} th{background:#eef2f7}
        .muted{color:#888;text-align:center} .sign{margin-top:40px;display:flex;justify-content:space-between}
      </style></head><body>
      <h3>${esc(this.internalCompanyName)}</h3><div>BILL OF ENTRY CHECKLIST</div>
      <div class="grid">
        <div><span>Booking No</span>${esc(b.bookingNo || '-')}</div>
        <div><span>Booking Date</span>${d(b.bookingDate)}</div>
        <div><span>Shipment Type</span>${esc(this.shipmentTypeLabel(b.shipmentType))}</div>
        <div><span>Shipper</span>${esc(b.shipper)}</div>
        <div><span>Consignee</span>${esc(b.consignee)}</div>
        <div><span>CHA</span>${esc(b.customHouseAgent)}</div>
        <div><span>Port of Loading</span>${esc(b.originPort)}</div>
        <div><span>Port of Discharge</span>${esc(b.destinationPort)}</div>
        <div><span>MBL / HBL</span>${esc(b.mblNo)} / ${esc(b.hblNo)}</div>
        <div><span>IGM No</span>${esc(this.arrivalNotice?.igmNo)}</div>
        <div><span>Vessel / Voyage</span>${esc(b.vesselName)} ${esc(b.voyageNo)}</div>
        <div><span>Packages</span>${esc(b.noOfPackages)} ${esc(b.packageType)}</div>
        <div><span>Gross / Net Wt</span>${esc(b.grossWt)} / ${esc(b.netWt)} ${esc(b.wtUnit)}</div>
        <div><span>Volume (CBM)</span>${esc(b.volumeCbm)}</div>
      </div>
      ${table('Commercial Invoices', this.invoices, [['Inv No', x => x.invNo], ['Date', x => d(x.invDate)], ['Currency', x => x.invCurrency],
        ['Value', x => x.invoiceValue ?? x.grossTotal], ['Terms', x => x.shipmentTerms]])}
      ${table('Bills of Entry', this.billOfEntries, [['BE No', x => x.beNo], ['BE Date', x => d(x.beDate)], ['IGM No', x => x.igmNo],
        ['Clearance Type', x => x.clearanceType], ['Ass. Value', x => x.assValue], ['Duty', x => x.dutyAmount], ['Out of Charge', x => d(x.outOfCharge)]])}
      ${table('Containers', this.containers, [['Cont No', x => x.contNo], ['Type', x => x.contType], ['Liner Seal', x => x.linerSealNo],
        ['Custom Seal', x => x.customSealNo], ['Pkgs', x => x.noOfPkg], ['Gross Wt', x => x.grossWt]])}
      <h4>Goods Description</h4><div>${esc(b.goodsDescription || b.commodity || '-')}</div>
      <div class="sign"><div>Prepared by: ${esc(this.currentUserName)}</div><div>Checked by: ____________________</div></div>
      <script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
  }

  // Cancel booking (with reason)
  openCancelBooking() {
    if (this.isCancelled) { this.api.solidErrorMessage('Booking is already cancelled'); return; }
    this.booking.patchValue({ cancelReason: '' });
    $('#cancelBookingModal').modal('show');
  }
  closeCancelBooking() { $('#cancelBookingModal').modal('hide'); }
  confirmCancelBooking() {
    if (!`${this.booking.value.cancelReason || ''}`.trim()) { this.api.solidErrorMessage('Enter the reason for cancelling'); return; }
    this.booking.patchValue({
      bookingStatus: 'CANCELLED', cancelledAt: new Date().toISOString(), cancelledBy: this.currentUserName,
    });
    this.closeCancelBooking();
    this.api.successMessage('Booking marked as cancelled — click Update to save');
  }

  markChaCompleted() {
    if (this.booking.value.chaCompleted) return;
    if (!this.billOfEntries.length) { this.api.solidErrorMessage('Add the Bill of Entry before completing CHA operation'); this.showBookingTab('#bk-bill-of-entry'); return; }
    this.booking.patchValue({ chaCompleted: true, chaCompletedAt: new Date().toISOString(), chaCompletedBy: this.currentUserName });
    this.api.successMessage('CHA operation marked completed — click Update to save');
  }

  /** `after` given → save quietly, keep the popup open, then run it (used by Create Bill) */
  upsertBooking(after?: () => void) {
    const v = this.booking.value;
    if (!v.bookingParty?.trim())    { this.api.solidErrorMessage('Booking Party is required'); return; }
    if (!v.originPort?.trim())      { this.api.solidErrorMessage('Origin Port is required'); return; }
    if (!v.destinationPort?.trim()) { this.api.solidErrorMessage('Destination Port is required'); return; }
    if (!v.shipper?.trim())         { this.api.solidErrorMessage('Shipper is required'); return; }
    if (!v.consignee?.trim())       { this.api.solidErrorMessage('Consignee is required'); return; }
    if (!v.wtUnit)                  { this.api.solidErrorMessage('WT Unit is required'); return; }

    if (this.uploadingCount > 0) { this.api.solidErrorMessage('Please wait — a file is still uploading'); return; }

    this.isSaving = true;
    const isUpdate = !!v.id;
    const url = isUpdate ? 'impBooking/update' : 'impBooking/create';

    const payload = {
      ...this.booking.getRawValue(),
      invoices: this.invoices,
      billOfEntries: this.billOfEntries,
      arrivalNotice: this.arrivalNotice,
      containers: this.containers,
      packageLines: this.packageLines,
      transports: this.transports,
      transShipments: this.transShipments,
      internalDocs: this.internalDocs,
      customerDocs: this.customerDocs,
      chargeSets: this.chargeSets,
      purchaseBills: this.purchaseBills,
      vouchers: this.vouchers,
      invoiceMandatoryTypes: this.invoiceMandatoryTypes,
      // kept for older endpoints still reading the flat keys
      sellingCharges: this.chargeSets['FFR']['SELLING'],
      purchaseCharges: this.chargeSets['FFR']['PURCHASE'],
    };

    this.api.post(url, payload).subscribe({
      next: (res: any) => {
        this.isSaving = false;
        // the booking no comes back once the booking is CONFIRMED (drafts have none)
        const hadNo = !!v.bookingNo;
        if (res?.data?.id) this.booking.patchValue({ id: res.data.id, bookingNo: res.data.bookingNo || '' });
        if (!hadNo && res?.data?.bookingNo) this.api.successMessage(`Booking confirmed — Booking No ${res.data.bookingNo}`);
        this.loadBookings(false);
        this.loadHistory(this.booking.value.id);      // the save is in the History tab straight away
        if (after) { after(); return; }
        // the popup stays open after Save / Update — close it with Close
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
      },
      error: (err: any) => {
        this.isSaving = false;
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || 'Something went wrong');
      }
    });
  }

  // ── Booking clone ──
  cloneBooking(row: any) {
    this.fetchBooking(row?.id, (data) => {
      this.applyBooking(data);
      this.resetForClone();
      $('#bookingModal').modal('show');
      this.api.successMessage('Booking cloned — review and save');
    });
  }

  /** what a cloned booking must NOT carry over */
  private resetForClone() {
    this.booking.patchValue({
      id: '', bookingNo: '', bookingRef: '', bookingStatus: 'DRAFT', status: 1,
      bookingDate: new Date().toISOString().slice(0, 10), invoiceNo: '',
      cancelReason: '', cancelledAt: '', cancelledBy: '',
      chaCompleted: false, chaCompletedAt: '', chaCompletedBy: '',
    });
    this.billOfEntries = []; this.arrivalNotice = {}; this.invoices = []; this.emails = []; this.history = [];
    this.internalDocs = []; this.customerDocs = []; this.purchaseBills = []; this.vouchers = [];
  }

  cloneCurrentBooking() {
    this.resetForClone();
    this.api.successMessage('Cloned into a new booking — review and save');
  }

  uploadOptions() {
    this.api.solidErrorMessage('Upload Options — wire to your bulk upload endpoint.');
  }

  // ==========================================================
  // COMMERCIAL INVOICE
  // ==========================================================
  // ── Commercial Invoice popup (MAIN details only) ──
  invEdit: any = {};
  invEditIndex = -1;

  private newInvoice() {
    const b = this.booking.value;
    return {
      slNo: this.invoices.length + 1,
      invNo: '',
      invDate: new Date().toISOString().slice(0, 10),
      invoiceValue: 0,
      invCurrency: '',
      exchangeRate: 0,
      localValue: 0,
      shipmentTerms: b.natureOfContract || '',
      quantity: '',
      packages: b.noOfPackages || '',
      grossWt: b.grossWt || '',
      netWt: b.netWt || '',
      chargeWt: '',
      goodsDesc: b.goodsDescription || b.commodity || '',
      marksAndNos: b.marksAndNos || '',
      // kept for the list / later billing
      invTo: b.consignee || '',
      invStatus: 'DRAFT_BILL',
    };
  }

  addInvoice() { this.openInvoice(-1); }

  openInvoice(index: number) {
    this.invEditIndex = index;
    this.invEdit = index < 0 ? this.newInvoice() : { ...this.invoices[index] };
    $('#invModal').modal('show');
  }

  closeInvoice() {
    $('#invModal').modal('hide');
    this.invEdit = {};
    this.invEditIndex = -1;
  }

  // Local Value (INR) = Invoice Value × Exchange Rate (INR invoices use rate 1)
  recalcInvoiceLocal() {
    const v = this.invEdit;
    if (v.invCurrency === 'INR' && !(parseFloat(v.exchangeRate) > 0)) v.exchangeRate = 1;
    const val  = parseFloat(v.invoiceValue) || 0;
    const rate = parseFloat(v.exchangeRate) || 0;
    v.localValue = +(val * rate).toFixed(2);
  }

  saveInvoice() {
    const v = this.invEdit;
    if (!`${v.invNo ?? ''}`.trim()) { this.api.solidErrorMessage('Invoice No is required'); return; }
    if (!v.invDate)                  { this.api.solidErrorMessage('Invoice Date is required'); return; }
    if (!v.invCurrency)              { this.api.solidErrorMessage('Select Currency'); return; }

    const dup = this.invoices.some((x, i) =>
      i !== this.invEditIndex && `${x.invNo}`.trim().toLowerCase() === `${v.invNo}`.trim().toLowerCase());
    if (dup) { this.api.solidErrorMessage('Invoice No already added'); return; }

    this.recalcInvoiceLocal();
    v.invNo = `${v.invNo}`.trim();
    v.grossTotal = v.invoiceValue;          // older list/preview code reads grossTotal

    if (this.invEditIndex < 0) this.invoices.push({ ...v });
    else this.invoices[this.invEditIndex] = { ...v };

    this.invoices.forEach((x, i) => x.slNo = i + 1);
    this.syncBookingInvoiceNo();
    this.closeInvoice();
  }

  removeInvoice(i: number) {
    this.invoices.splice(i, 1);
    this.invoices.forEach((x, idx) => x.slNo = idx + 1);
    this.syncBookingInvoiceNo();
  }

  // booking header "Invoice No" (used in list + search) = all invoice numbers
  private syncBookingInvoiceNo() {
    if (!this.booking.get('invoiceNo')) return;
    this.booking.patchValue({ invoiceNo: this.invoices.map(x => x.invNo).filter(Boolean).join(', ') });
  }
  previewInvoice(_inv: any) { this.api.solidErrorMessage('Save the booking, then generate the invoice PDF.'); }
  packingList(_inv: any)    { this.api.solidErrorMessage('Packing list PDF — hook to your report endpoint.'); }

  // ==========================================================
  // BILL OF ENTRY (grid + detail modal) — the import side of the Shipping Bill
  // ==========================================================
  beClearanceTypes = ['BONDING', 'EX BOND', 'HOME CONSUMPTION', 'IN BOND SALES - EX BOND', 'SECTION-49'];
  yesNo = ['Y', 'N'];

  /** a new BE starts with what the booking / arrival notice already knows */
  private newBillOfEntry() {
    const v = this.booking.value, an = this.arrivalNotice || {};
    const day = (x: any) => `${x || ''}`.slice(0, 10);
    return {
      // filing
      beNo: '', beDate: '', igmNo: an.igmNo || '', igmDate: day(an.igmDate),
      mblNo: v.mblNo || '', mblDate: day(v.mblDate), hblNo: v.hblNo || '', hblDate: day(v.hblDate),
      checklistSentDate: '', approvalDate: '', dutyAmount: '', dutyPaid: '',
      cifValue: '', assValue: '', pdBondNo: '', clearanceType: '',
      rms: '', rmsNumber: '', rmsDate: '', openOrder: '', commodity: v.commodity || '',
      // documentation
      etd: day(an.etd), eta: day(an.eta), assessmentComplete: '', tr6: '',
      depositAmount: '', depositDate: '', refundAmount: '', refundDate: '', outOfCharge: '',
      // field staff
      inspectionComplete: '', clearanceStaff: '', movementDate: '', clearanceDate: '',
    };
  }

  openBillOfEntry(index: number) {
    this.beEditIndex = index;
    this.beEdit = index < 0 ? this.newBillOfEntry() : { ...this.newBillOfEntry(), ...this.billOfEntries[index] };
    $('#beModal').modal('show');
  }

  saveBillOfEntry() {
    const be = { ...this.beEdit };
    if (be.rms !== 'Y') { be.rmsNumber = ''; be.rmsDate = ''; }   // RMS No / Date only when RMS = Y
    if (this.beEditIndex < 0) this.billOfEntries.push(be);
    else this.billOfEntries[this.beEditIndex] = be;
    this.closeBillOfEntry();
  }

  closeBillOfEntry() {
    $('#beModal').modal('hide');
    this.beEdit = {}; this.beEditIndex = -1;
  }

  removeBillOfEntry(i: number) { this.billOfEntries.splice(i, 1); }

  // ==========================================================
  // ARRIVAL NOTICE (popup from Main → Arrival Notice; saved with the booking)
  // ==========================================================
  arrivalNotice: any = {};
  anEdit: any = { charges: [] };

  /** address text of a company's branch (Company Master) */
  private addressOf(name: string, city: string): string {
    const c = this.companies.find(x => x.companyName === `${name || ''}`.trim().toUpperCase());
    const b = c?.branches?.find((x: any) => x.city === city) || c?.branches?.find((x: any) => x.isDefault) || c?.branches?.[0];
    return b?.address || '';
  }
  /** Address dropdown in the arrival notice = branch cities of the company typed above it */
  anBranches(field: 'shipper' | 'consignee' | 'notifyParty'): string[] {
    const c = this.companies.find(x => x.companyName === `${this.anEdit[field] || ''}`.trim().toUpperCase());
    const cities: string[] = c ? c.branches.map((b: any) => b.city) : [];
    const cur = this.anEdit[`${field}Branch`];
    return cur && !cities.includes(cur) ? [cur, ...cities] : cities;
  }
  /** company picked from the dropdown → its default branch and that branch's address */
  onAnParty(field: 'shipper' | 'consignee' | 'notifyParty', company: any) {
    if (!company) return;   // typed text that matches no company: keep the branch / address as they are
    const b = company.branches?.find((x: any) => x.isDefault) || company.branches?.[0];
    this.anEdit[`${field}Branch`] = b?.city || '';
    this.anEdit[`${field}Address`] = b?.address || '';
  }
  onAnBranch(field: 'shipper' | 'consignee' | 'notifyParty') {
    this.anEdit[`${field}Address`] = this.addressOf(this.anEdit[field], this.anEdit[`${field}Branch`]);
  }

  private newArrivalNotice() {
    const v = this.booking.value;
    const notify = v.notifyParty || v.consignee || '';
    const notifyBranch = v.notifyParty ? '' : (v.consigneeBranch || '');
    return {
      shipper: v.shipper || '', shipperBranch: v.shipperBranch || '', shipperAddress: this.addressOf(v.shipper, v.shipperBranch),
      consignee: v.consignee || '', consigneeBranch: v.consigneeBranch || '', consigneeAddress: this.addressOf(v.consignee, v.consigneeBranch),
      notifyParty: notify, notifyPartyBranch: notifyBranch, notifyPartyAddress: this.addressOf(notify, notifyBranch),
      description: v.commodity || v.goodsDescription || '',
      canNo: '', lineNo: '', subLineNo: '',
      etd: '', eta: v.vesselArrival || '', atd: '', ata: '',
      igmNo: '', igmDate: '', inwardDate: '', gatewayIgmNo: '', gatewayIgmDate: '',
      charges: [] as any[],
    };
  }

  openArrivalNotice() {
    const saved = JSON.parse(JSON.stringify(this.arrivalNotice || {}));
    this.anEdit = { ...this.newArrivalNotice(), ...saved };
    if (!Array.isArray(this.anEdit.charges)) this.anEdit.charges = [];
    $('#anModal').modal('show');
  }
  closeArrivalNotice() { $('#anModal').modal('hide'); }

  addAnCharge() {
    this.anEdit.charges.push({ chargeType: '', currency: 'INR', exchangeRate: 1, ratePerUnit: 0, unit: '', noOfUnits: 1,
                               taxPct: 18, payableBy: 'B', billIssued: false, remarks: '' });
  }
  removeAnCharge(i: number) { this.anEdit.charges.splice(i, 1); }
  /** net / tax / total of one arrival-notice charge, in INR */
  anCalc(c: any) {
    const net = (+c.ratePerUnit || 0) * (+c.noOfUnits || 0) * (c.currency === 'INR' ? 1 : (+c.exchangeRate || 1));
    const tax = net * (+c.taxPct || 0) / 100;
    return { net: Math.round(net * 100) / 100, tax: Math.round(tax * 100) / 100, total: Math.round((net + tax) * 100) / 100 };
  }
  hasChargeType(name: string) { return this.chargeTypes.some((t: any) => t.chargeName === name); }
  get anTotal() { return (this.anEdit.charges || []).reduce((t: number, c: any) => t + this.anCalc(c).total, 0); }
  onAnChargeType(c: any) {
    const ct = this.chargeTypes.find((t: any) => t.chargeName === c.chargeType);
    if (!ct) return;
    if (ct.currency) c.currency = ct.currency;
    if (ct.defaultRate && !+c.ratePerUnit) c.ratePerUnit = +ct.defaultRate;
    c.taxPct = ct.gstApplicable ? (+ct.gstPercent || 18) : 0;
  }

  /** UPDATE: keep the arrival notice on the booking (and save the booking straight away if it already exists) */
  updateArrivalNotice() {
    this.arrivalNotice = JSON.parse(JSON.stringify(this.anEdit));
    this.booking.patchValue({ arrivalNoticeFlag: true });
    this.closeArrivalNotice();
    if (this.isEditMode) this.upsertBooking(() => this.api.successMessage('Arrival notice saved'));
    else this.api.successMessage('Arrival notice kept — click Save to save the booking');
  }

  /** PRINT ARRIVAL NOTICE (our letterhead) / PRE PRINT (values only, for pre-printed stationery) */
  printArrivalNotice(prePrint = false) {
    const a = this.anEdit, b = this.booking.value;
    this.logView('PRINT', prePrint ? 'Arrival Notice (pre-print)' : 'Arrival Notice');
    const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[ch]);
    const d = (v: any) => { if (!v) return ''; const x = new Date(v); return isNaN(x.getTime()) ? esc(v) : x.toLocaleDateString('en-GB'); };
    const money = (n: number) => (+n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const lbl = (t: string) => prePrint ? '' : t;
    const party = (title: string, name: any, addr: any) => `<div class="box"><div class="k">${lbl(title)}</div><b>${esc(name)}</b><div class="pre">${esc(addr)}</div></div>`;
    const kv = (k: string, v: any) => `<tr><td class="k">${lbl(k)}</td><td>${v || ''}</td></tr>`;
    const charges = (a.charges || []).filter((c: any) => `${c.chargeType || ''}`.trim());
    const rows = charges.map((c: any, i: number) => {
      const x = this.anCalc(c);
      return `<tr><td>${i + 1}</td><td>${esc(c.chargeType)}</td><td>${esc(c.currency)}</td><td class="r">${esc(c.ratePerUnit)}</td>
        <td class="r">${esc(c.noOfUnits)}</td><td class="r">${c.currency === 'INR' ? '' : esc(c.exchangeRate)}</td><td class="r">${money(x.net)}</td>
        <td class="r">${esc(c.taxPct)}%</td><td class="r">${money(x.tax)}</td><td class="r">${money(x.total)}</td></tr>`;
    }).join('');
    const total = charges.reduce((t: number, c: any) => t + this.anCalc(c).total, 0);
    const conts = this.containers.length
      ? this.containers.map(c => [c.contNo, c.contType].filter(Boolean).join(' / ')).filter(Boolean).join(', ')
      : (b.noOfContainer || '');

    const w = window.open('', '_blank', 'width=1000,height=900');
    if (!w) { this.api.solidErrorMessage('Allow pop-ups to print'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Arrival Notice - ${esc(b.bookingNo || '')}</title><style>
      @page { size: A4; margin: 10mm; } * { box-sizing: border-box; }
      body { font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #000; margin: 0; text-transform: uppercase; }
      .page { border: ${prePrint ? '0' : '1px solid #000'}; padding: 10px 12px; min-height: 270mm; }
      .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: ${prePrint ? '0' : '1px solid #000'}; padding-bottom: 6px; min-height: 70px; }
      .head h2 { margin: 0 0 4px; font-size: 17px; } .title { text-align: center; font-weight: bold; font-size: 15px; margin: 8px 0; letter-spacing: 1px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .box { border: ${prePrint ? '0' : '1px solid #999'}; padding: 6px 8px; min-height: 74px; } .box .k { font-size: 10px; color: #444; font-weight: bold; margin-bottom: 2px; }
      .pre { white-space: pre-line; } table { width: 100%; border-collapse: collapse; }
      .info td { padding: 3px 4px; vertical-align: top; } .info td.k { width: 130px; color: #444; font-weight: bold; }
      .ch { margin-top: 10px; } .ch th, .ch td { border: ${prePrint ? '0' : '1px solid #999'}; padding: 4px 5px; } .ch th { background: ${prePrint ? 'transparent' : '#eef2f7'}; font-size: 10.5px; }
      .r { text-align: right; } .tot td { font-weight: bold; }
      .note { margin-top: 14px; font-size: 10px; text-transform: none; } .sign { margin-top: 40px; text-align: right; font-weight: bold; }
    </style></head><body><div class="page">
      <div class="head">${prePrint ? '<div></div>' : `<div><h2>${esc(this.internalCompanyName)}</h2><div>NO 12, HARBOUR VIEW ROAD, AMBATTUR INDUSTRIAL ESTATE, CHENNAI 600058</div></div>`}
        <table class="info" style="width:auto">${kv('Booking No', esc(b.bookingNo))}${kv('Date', d(new Date()))}</table></div>
      <div class="title">${lbl('ARRIVAL NOTICE')}</div>
      <div class="grid">
        ${party('Shipper', a.shipper, a.shipperAddress)}${party('Consignee', a.consignee, a.consigneeAddress)}
        ${party('Notify Party', a.notifyParty, a.notifyPartyAddress)}
        <div class="box"><table class="info">${kv('CAN No', esc(a.canNo))}${kv('Line No / Sub Line', [a.lineNo, a.subLineNo].filter(Boolean).map(esc).join(' / '))}
          ${kv('IGM No / Date', [esc(a.igmNo), d(a.igmDate)].filter(Boolean).join(' / '))}${kv('Inward Date', d(a.inwardDate))}
          ${kv('Gateway IGM', [esc(a.gatewayIgmNo), d(a.gatewayIgmDate)].filter(Boolean).join(' / '))}</table></div>
      </div>
      <table class="info" style="margin-top:8px">
        ${kv('Vessel / Voyage', [b.vesselName, b.voyageNo].filter(Boolean).map(esc).join(' / '))}
        ${kv('Port of Loading', esc(b.originPort))}${kv('Port of Discharge', esc(b.destinationPort))}${kv('Place of Delivery', esc(b.placeOfDelivery))}
        ${kv('ETD / ATD', [d(a.etd), d(a.atd)].filter(Boolean).join(' / '))}${kv('ETA / ATA', [d(a.eta), d(a.ata)].filter(Boolean).join(' / '))}
        ${kv('MBL No', [esc(b.mblNo), d(b.mblDate)].filter(Boolean).join(' DT '))}${kv('HBL No', [esc(b.hblNo), d(b.hblDate)].filter(Boolean).join(' DT '))}
        ${kv('Containers', esc(conts))}
        ${kv('Packages', [esc(b.noOfPackages), esc(b.packageType)].filter(Boolean).join(' '))}
        ${kv('Gross / Net Wt', [esc(b.grossWt), esc(b.netWt)].filter(Boolean).join(' / ') + (b.grossWt || b.netWt ? ' ' + esc(b.wtUnit || 'KGS') : ''))}
        ${kv('Volume', b.volumeCbm ? esc(b.volumeCbm) + ' CBM' : '')}
        ${kv('Description', `<span class="pre">${esc(a.description)}</span>`)}
      </table>
      ${charges.length ? `<table class="ch"><thead><tr><th>#</th><th>${lbl('Charge')}</th><th>${lbl('Curr')}</th><th>${lbl('Rate')}</th><th>${lbl('Units')}</th>
        <th>${lbl('Ex. Rate')}</th><th>${lbl('Net (INR)')}</th><th>${lbl('Tax %')}</th><th>${lbl('Tax')}</th><th>${lbl('Total (INR)')}</th></tr></thead>
        <tbody>${rows}<tr class="tot"><td colspan="9" class="r">${lbl('Total')}</td><td class="r">${money(total)}</td></tr></tbody></table>` : ''}
      ${prePrint ? '' : `<div class="note">Please arrange to collect the Delivery Order on presentation of the original Bill of Lading and payment of the above charges.
        Charges are subject to change as per the liner / CFS tariff at the time of delivery.</div>
      <div class="sign">For ${esc(this.internalCompanyName)}<br><br><br>Authorised Signatory</div>`}
    </div><script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
  }

  // ==========================================================
  // CONTAINER (grid + detail modal)
  // ==========================================================
  private newContainer() {
    return {
      ownership: 'LEASED', contNo: '', contType: '', containerIso: '', invoiceNo: '', poNo: '',
      noOfPkg: '', packageType: '', emptyWt: 0, grossWt: '', netWt: '', excessWt: 0,
      unitWt: 'KGS', volumeCbm: '', maxPayloadWt: '', hsCode: '', goodsDescription: '',
      linerSealNo: '', customSealNo: '', exciseSealNo: '', sealDate: '',
      surveyDate: '', fumigationDate: '', lashingDate: '',
      weighbridgeSlipNo: '', weighbridgeDate: '', vgmWeight: '',
      plotYard: '', plotYardIn: '', plotYardOut: '', plotYardHaltingDays: 0,
      placeOfLoading: '', factoryIn: '', factoryOut: '', fHaltingDays: 0,
      cfs: '', cfsIn: '', clearanceType: '', stuffingDate: '', cfsOut: '',
      customsClearance: '', cfsHaltingDays: 0, sbNo: '', beNo: '',
      // shown on the BL tab
      otSealNo: '', docNoOfPkgs: '', docGrossWt: '', docNetWt: '', docVolume: '',
    };
  }

  openContainer(index: number) {
    this.contEditIndex = index;
    this.contEdit = index < 0
      ? { ...this.newContainer(), ...this.packagesFromMain(-1) }   // new container: pre-fill from Main → Package Details
      : { ...this.containers[index] };
    $('#contModal').modal('show');
  }

  /**
   * Packages & weight for a container, taken from the booking's Main tab (Shipment Details).
   * Numbers are the booking total MINUS what other containers already carry, so the first
   * container gets everything and later ones get the balance. `share` splits that balance
   * evenly (used when several container rows are created at once).
   */
  private packagesFromMain(excludeIndex: number, share = 1) {
    const b = this.booking.value;
    const num = (v: any) => parseFloat(v) || 0;
    const others = this.containers.filter((_, i) => i !== excludeIndex);
    const used = (key: string) => others.reduce((t, c) => t + num(c[key]), 0);
    const bal = (total: any, key: string, dp: number) => {
      const left = (num(total) - used(key)) / share;
      return left > 0 ? +left.toFixed(dp) : '';
    };
    return {
      noOfPkg:          bal(b.noOfPackages, 'noOfPkg', 0),
      packageType:      b.packageType || '',
      grossWt:          bal(b.grossWt, 'grossWt', 3),
      netWt:            bal(b.netWt, 'netWt', 3),
      unitWt:           b.wtUnit || 'KGS',
      volumeCbm:        bal(b.volumeCbm, 'volumeCbm', 3),
      goodsDescription: b.goodsDescription || b.commodity || '',
    };
  }

  /** "Fetch from Main" button inside the container popup */
  fetchContainerFromMain() {
    Object.assign(this.contEdit, this.packagesFromMain(this.contEditIndex));
    this.recalcContainer();
  }

  saveContainer() {
    if (!this.contEdit.contNo?.trim()) { this.api.solidErrorMessage('Container No is required'); return; }
    if (this.contEditIndex < 0) this.containers.push({ ...this.contEdit });
    else this.containers[this.contEditIndex] = { ...this.contEdit };
    this.closeContainer();
  }

  closeContainer() {
    $('#contModal').modal('hide');
    this.contEdit = {}; this.contEditIndex = -1;
  }

  removeContainer(i: number) { this.containers.splice(i, 1); }

  // ── No Of Container (Main) ──────────────────────────────────────────────
  //   Plain text typed at booking time ("2*40 HC, 1*20 GP") — container numbers are not known yet.
  //   The + button opens a small popup: count + type per line → written into the box as text.
  //   The Container tab is filled separately later; the two do not change each other.

  noc: { n: number | null; type: string }[] = [];

  /** "2*40 HC, 1 x 20 GP" → [{n:2,type:'40 HC'},{n:1,type:'20 GP'}]; parts it can't read are dropped */
  private parseNoc(text: string): { n: number; type: string }[] {
    return `${text || ''}`.split(',').map(p => p.trim()).filter(Boolean).map(p => {
      const m = p.match(/^(\d+)\s*(?:[*xX×]\s*(.+))?$/);
      return m ? { n: +m[1], type: (m[2] || '').trim().toUpperCase() } : null;
    }).filter(Boolean) as { n: number; type: string }[];
  }

  openNoc() {
    const rows = this.parseNoc(this.booking.value.noOfContainer);
    this.noc = rows.length ? rows.map(r => ({ ...r })) : [{ n: 1, type: '' }];
    $('#nocModal').modal('show');
  }
  addNocRow() { this.noc.push({ n: 1, type: '' }); }
  removeNocRow(i: number) { this.noc.splice(i, 1); if (!this.noc.length) this.addNocRow(); }
  get nocPreview(): string {
    return this.noc.filter(r => +r.n! > 0).map(r => r.type ? `${+r.n!}*${r.type}` : `${+r.n!}`).join(', ');
  }
  saveNoc() {
    if (this.noc.some(r => +r.n! > 0 && !r.type)) { this.api.solidErrorMessage('Select the container type for every line'); return; }
    this.booking.patchValue({ noOfContainer: this.nocPreview });
    this.booking.markAsDirty();
    $('#nocModal').modal('hide');
  }
  closeNoc() { $('#nocModal').modal('hide'); }

  recalcContainer() {
    const c = this.contEdit;
    const gross = parseFloat(c.grossWt) || 0;
    const empty = parseFloat(c.emptyWt) || 0;
    const maxPayload = parseFloat(c.maxPayloadWt) || 0;
    const cargo = gross - empty;
    c.excessWt = maxPayload && cargo > maxPayload ? (cargo - maxPayload).toFixed(2) : 0;
    if (gross && empty && !c.vgmWeight) c.vgmWeight = gross.toFixed(2);
  }

  recalcHalting(panel: 'plot' | 'factory' | 'cfs') {
    const c = this.contEdit;
    const days = (a: any, b: any) => {
      if (!a || !b) return 0;
      const ms = new Date(b).getTime() - new Date(a).getTime();
      return ms > 0 ? Math.ceil(ms / 86400000) : 0;
    };
    if (panel === 'plot')    c.plotYardHaltingDays = days(c.plotYardIn, c.plotYardOut);
    if (panel === 'factory') c.fHaltingDays        = days(c.factoryIn, c.factoryOut);
    if (panel === 'cfs')     c.cfsHaltingDays      = days(c.cfsIn, c.cfsOut);
  }

  submitVgm(_c: any) { this.api.solidErrorMessage('Submit VGM — hook to your VGM submission endpoint.'); }
  generateVgm()      { this.api.solidErrorMessage('VGM — hook to your VGM report endpoint.'); }
  excelUploadContainers() { this.api.solidErrorMessage('Excel upload for containers — wire to your import endpoint.'); }

  // ==========================================================
  // TRANSPORT
  // ==========================================================
  // Transport popup (ADD / VIEW) + client-side paging for the grid
  tripTypes = ['ONE WAY', 'ROUND TRIP', 'EMPTY PICKUP', 'EMPTY RETURN', 'SHUTTLE'];
  vehicleOwnerships = ['INTERNAL', 'EXTERNAL - SUB-CONTRACTED', 'EXTERNAL - CUSTOMER ARRANGED', 'COLOADER ARRANGED'];
  trEdit: any = {};
  trEditIndex = -1;
  trPage = 1;
  trPageSize = 10;
  trPageSizes = [10, 25, 50];

  get transportPage(): any[] {
    const start = (this.trPage - 1) * this.trPageSize;
    return this.transports.slice(start, start + this.trPageSize);
  }
  get trTotalPages(): number { return Math.max(1, Math.ceil(this.transports.length / this.trPageSize)); }
  trGo(p: number) { this.trPage = Math.min(Math.max(1, p), this.trTotalPages); }

  private newTransport() {
    const b = this.booking.value;
    return {
      vehicleOwnership: 'INTERNAL',
      transporterName: b.transporter || '', transporterMobile: '', vehicleNo: '',
      tripType: 'ONE WAY',
      startDateTime: '', endDateTime: '', tripDuration: 0,
      loadPoint: b.pickupLocation || '', unloadPoint: b.deliveryLocation || '',
      startReading: 0, endReading: 0, tripDistance: 0, withLoadKm: '', withoutLoadKm: '',
      tripFrom: b.placeOfReceipt || '', tripTo: b.originPort || '',
      containers: [] as string[],
      remarks: '',
    };
  }

  addTransport() { this.openTransport(-1); }

  openTransport(index: number) {
    this.trEditIndex = index;
    const t = index < 0 ? this.newTransport() : this.transports[index];
    this.trEdit = { ...t, containers: [...(t.containers || [])] };
    $('#transportModal').modal('show');
  }

  closeTransport() {
    $('#transportModal').modal('hide');
    this.trEdit = {};
    this.trEditIndex = -1;
  }

  /** container numbers available to pick (from the Container tab) */
  get transportContainerOptions(): string[] {
    return this.containers.map(c => c.contNo || '').filter(Boolean);
  }

  /** names / vehicle numbers already used on this booking — suggestions for the popup inputs */
  get transporterNameOptions(): string[] {
    const b = this.booking?.value || {};
    return [...new Set([b.transporter, ...this.transports.map(t => t.transporterName),
      ...(this.companiesByType['TRANSPORTER'] || []).map(c => c.companyName)].filter(Boolean))];
  }
  get vehicleNoOptions(): string[] {
    return [...new Set(this.transports.map(t => t.vehicleNo).filter(Boolean))];
  }

  /** Trip Duration (hours) = Trip End − Trip Start; Trip Distance (km) = End Reading − Start Reading */
  recalcTrip() {
    const t = this.trEdit;
    const s = t.startDateTime ? new Date(t.startDateTime).getTime() : 0;
    const e = t.endDateTime ? new Date(t.endDateTime).getTime() : 0;
    t.tripDuration = s && e && e > s ? +((e - s) / 3600000).toFixed(2) : 0;

    const r1 = parseFloat(t.startReading) || 0, r2 = parseFloat(t.endReading) || 0;
    t.tripDistance = r2 > r1 ? +(r2 - r1).toFixed(1) : 0;
  }

  /** filling one of With Load / Without Load puts the balance of Trip Distance in the other */
  splitTripKm(changed: 'with' | 'without') {
    const t = this.trEdit, dist = parseFloat(t.tripDistance) || 0;
    if (!dist) return;
    const v = parseFloat(changed === 'with' ? t.withLoadKm : t.withoutLoadKm);
    if (isNaN(v)) return;
    const rest = Math.max(0, +(dist - v).toFixed(1));
    if (changed === 'with') t.withoutLoadKm = rest; else t.withLoadKm = rest;
  }

  addVehicleNo() { this.api.solidErrorMessage('Vehicle master — type the vehicle number for now (master popup comes later).'); }

  toggleTransportContainer(no: string, ev: any) {
    const list: string[] = this.trEdit.containers || [];
    this.trEdit.containers = ev.target.checked ? [...list, no] : list.filter(x => x !== no);
  }

  containerInfo(t: any): string {
    const nos: string[] = t.containers || [];
    return nos.map(no => {
      const c = this.containers.find(x => x.contNo === no);
      return c?.contType ? `${no} (${c.contType})` : no;
    }).join(', ');
  }

  saveTransport() {
    const t = this.trEdit;
    if (!`${t.vehicleNo ?? ''}`.trim()) { this.api.solidErrorMessage('Transport Vehicle No is required'); return; }
    if (t.startDateTime && t.endDateTime && new Date(t.endDateTime) < new Date(t.startDateTime)) {
      this.api.solidErrorMessage('Trip End cannot be before Trip Start'); return;
    }
    if ((parseFloat(t.endReading) || 0) && (parseFloat(t.endReading) || 0) < (parseFloat(t.startReading) || 0)) {
      this.api.solidErrorMessage('End Reading cannot be less than Start Reading'); return;
    }
    if (t.transporterMobile && !/^[0-9+\- ]{8,15}$/.test(`${t.transporterMobile}`.trim())) {
      this.api.solidErrorMessage('Enter a valid Transporter Mobile No'); return;
    }
    this.recalcTrip();
    t.vehicleNo = `${t.vehicleNo}`.trim().toUpperCase();

    if (this.trEditIndex < 0) {
      this.transports.push({ ...t });
      this.trGo(this.trTotalPages);               // jump to the page with the new row
    } else {
      this.transports[this.trEditIndex] = { ...t };
    }
    this.closeTransport();
  }

  removeTransport(i: number) {
    this.transports.splice(i, 1);
    this.trGo(this.trPage);
  }

  printTransportInstructions() {
    if (!this.transports.length) { this.api.solidErrorMessage('Add at least one transport row'); return; }
    const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const dt  = (v: any) => v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    const b = this.booking.value;
    const rows = this.transports.map((t, i) => `<tr>
        <td>${i + 1}</td><td>${esc(t.transporterName)}</td><td>${esc(t.vehicleNo)}</td><td>${esc(t.tripType)}</td><td>${esc(t.tripFrom)} → ${esc(t.tripTo)}</td>
        <td>${esc(t.loadPoint)}</td><td>${esc(t.unloadPoint)}</td><td>${esc(this.containerInfo(t))}</td>
        <td>${dt(t.startDateTime)}</td><td>${dt(t.endDateTime)}</td></tr>`).join('');

    const w = window.open('', '_blank', 'width=1100,height=750');
    if (!w) { this.api.solidErrorMessage('Allow pop-ups to print'); return; }
    w.document.write(`<html><head><title>Transport Instructions - ${esc(b.bookingNo || 'New Booking')}</title>
      <style>
        body{font-family:Arial,sans-serif;font-size:12px;padding:20px}
        h3{margin:0} h4{margin:4px 0 12px;font-weight:normal}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-bottom:12px}
        .grid div span{display:inline-block;width:130px;color:#555}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #999;padding:5px;text-align:left;vertical-align:top}
        th{background:#eef2f7} .box{border:1px solid #999;padding:8px;min-height:40px;white-space:pre-wrap}
        .locs{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:12px}
      </style></head><body>
      <h3>${esc(this.internalCompanyName)}</h3>
      <h4>TRANSPORT INSTRUCTIONS</h4>
      <div class="grid">
        <div><span>Booking No</span>${esc(b.bookingNo || '-')}</div>
        <div><span>Shipment Type</span>${esc(this.shipmentTypeLabel(b.shipmentType) || '-')}</div>
        <div><span>Shipper</span>${esc(b.shipper || '-')}</div>
        <div><span>Consignee</span>${esc(b.consignee || '-')}</div>
        <div><span>Origin Port</span>${esc(b.originPort || '-')}</div>
        <div><span>Destination Port</span>${esc(b.destinationPort || '-')}</div>
        <div><span>Packages</span>${esc(b.noOfPackages || '-')} ${esc(b.packageType || '')}</div>
        <div><span>Gross Wt</span>${esc(b.grossWt || '-')} ${esc(b.wtUnit || '')}</div>
      </div>
      <table><thead><tr><th>#</th><th>Transporter Name</th><th>Vehicle No</th><th>Trip Type</th><th>Trip</th>
        <th>Load Point</th><th>Unload Point</th><th>Containers</th><th>Start</th><th>End</th></tr></thead>
        <tbody>${rows}</tbody></table>
      <div class="locs">
        <div><b>Pickup Location</b><div class="box">${esc(b.pickupLocation)}</div></div>
        <div><b>Delivery Location</b><div class="box">${esc(b.deliveryLocation)}</div></div>
      </div>
      <script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
  }

  generateEway() { this.api.solidErrorMessage('Save the booking, then generate the E-Way bill.'); }

  // ==========================================================
  // DOCS
  // ==========================================================
  docList(): any[] { return this.docTab === 'INTERNAL' ? this.internalDocs : this.customerDocs; }

  addDoc(cat: 'INTERNAL' | 'CUSTOMER') {
    (cat === 'INTERNAL' ? this.internalDocs : this.customerDocs).push({
      fileName: '', attachmentType: '',
      createdBy: this.currentUserName || 'ADMIN',
      createdDate: new Date().toISOString().slice(0, 10),
      fileData: null as File | null,
    });
  }
  removeDoc(cat: 'INTERNAL' | 'CUSTOMER', i: number) {
    (cat === 'INTERNAL' ? this.internalDocs : this.customerDocs).splice(i, 1);
  }
  /** pick a file → upload straight away; the doc row keeps the server path */
  onDocFile(e: any, d: any) {
    const f: File | undefined = e.target.files?.[0];
    if (!f) return;
    this.uploadFile(f, this.docTab, (info) => {
      d.fileName = info.fileName; d.filePath = info.filePath;
      d.createdBy = info.uploadedBy || d.createdBy;
    }, () => { e.target.value = ''; });
  }

  private uploadFile(f: File, category: string, done: (info: any) => void, failed?: () => void) {
    if (f.size > 20 * 1024 * 1024) { this.api.solidErrorMessage('File is larger than 20 MB'); failed?.(); return; }
    const fd = new FormData();
    fd.append('file', f);
    fd.append('category', category);
    if (this.booking.value.id) fd.append('bookingId', `${this.booking.value.id}`);
    this.uploadingCount++;
    this.api.post('impBooking/uploadFile', fd).subscribe({
      next: (res: any) => {
        this.uploadingCount--;
        if (res?.status === 1) { done(res.data); this.api.successMessage('File uploaded'); }
        else { this.api.solidErrorMessage(res?.message || 'Upload failed'); failed?.(); }
      },
      error: (err: any) => { this.uploadingCount--; this.api.solidErrorMessage(err?.error?.message || 'Upload failed'); failed?.(); }
    });
  }
  uploadingCount = 0;

  fileUrl(filePath: string): string { return filePath ? `${environment.baseurl}${filePath}` : ''; }
  viewDoc(d: any) {
    if (d?.filePath) window.open(this.fileUrl(d.filePath), '_blank');
    else this.api.solidErrorMessage('No file uploaded');
  }
  sendDocMail(_d: any) { this.api.solidErrorMessage('Send Mail — will be wired to the email endpoint later.'); }

  // ==========================================================
  // TRANS-SHIPMENT / EMAILS
  // ==========================================================
  // Trans-shipment legs: ADD / VIEW popup + client-side paging
  tsEdit: any = {};
  tsEditIndex = -1;
  tsPage = 1;
  tsPageSize = 10;

  get transShipmentPage(): any[] {
    const start = (this.tsPage - 1) * this.tsPageSize;
    return this.transShipments.slice(start, start + this.tsPageSize);
  }
  get tsTotalPages(): number { return Math.max(1, Math.ceil(this.transShipments.length / this.tsPageSize)); }
  tsGo(p: number) { this.tsPage = Math.min(Math.max(1, p), this.tsTotalPages); }

  /** "TUTICORIN(INTUT),INDIA" → "INTUT" (falls back to the full text) */
  portCode(v: any): string {
    const m = `${v ?? ''}`.match(/\(([A-Z0-9]{3,6})\)/i);
    return m ? m[1].toUpperCase() : `${v ?? ''}`;
  }

  /**
   * New leg defaults — only "From" is filled:
   *  - 1st leg  : From = Origin Port
   *  - next legs: From = previous leg's To
   */
  private newTransShipment() {
    const prev = this.transShipments[this.transShipments.length - 1];
    const from = prev ? (prev.to || '') : (this.booking.value.originPort || '');
    return { from, to: '', vessel: '', voyage: '', berthingDate: '', etd: '', atd: '', eta: '', ata: '' };
  }

  addTransShipment() { this.openTransShipment(-1); }

  openTransShipment(index: number) {
    this.tsEditIndex = index;
    this.tsEdit = index < 0 ? this.newTransShipment() : { ...this.transShipments[index] };
    $('#tsModal').modal('show');
  }

  closeTransShipment() {
    $('#tsModal').modal('hide');
    this.tsEdit = {};
    this.tsEditIndex = -1;
  }

  saveTransShipment() {
    const t = this.tsEdit;
    if (!`${t.from ?? ''}`.trim()) { this.api.solidErrorMessage('From port is required'); return; }
    if (!`${t.to ?? ''}`.trim())   { this.api.solidErrorMessage('To port is required'); return; }
    if (this.portCode(t.from) === this.portCode(t.to)) { this.api.solidErrorMessage('From and To cannot be the same port'); return; }
    const before = (a: any, b: any) => a && b && new Date(b) < new Date(a);
    if (before(t.etd, t.eta)) { this.api.solidErrorMessage('ETA cannot be before ETD'); return; }
    if (before(t.atd, t.ata)) { this.api.solidErrorMessage('ATA cannot be before ATD'); return; }
    if (before(t.berthingDate, t.etd)) { this.api.solidErrorMessage('ETD cannot be before Berthing Date'); return; }

    if (this.tsEditIndex < 0) {
      this.transShipments.push({ ...t });
      this.tsGo(this.tsTotalPages);
    } else {
      this.transShipments[this.tsEditIndex] = { ...t };
    }
    this.syncTransitFromLegs();
    this.closeTransShipment();
  }

  removeTransShipment(i: number) {
    this.transShipments.splice(i, 1);
    this.tsGo(this.tsPage);
    this.syncTransitFromLegs();
  }

  /** Transit Days = last leg ETA − first leg ETD; Delivery Date = last leg ETA (only when both known) */
  private syncTransitFromLegs() {
    const first = this.transShipments[0], last = this.transShipments[this.transShipments.length - 1];
    if (!first?.etd || !last?.eta) return;
    const days = Math.round((new Date(last.eta).getTime() - new Date(first.etd).getTime()) / 86400000);
    this.booking.patchValue({ transitDays: days >= 0 ? days : '', deliveryDate: last.eta });
  }
  liveTracking() { this.api.solidErrorMessage('Live tracking — will be wired to the tracking service later.'); }

  composeEmail()      { this.api.solidErrorMessage('Compose — wire to your mail composer.'); }
  viewEmail(_m: any)  { this.api.solidErrorMessage('View mail — wire to your mail viewer.'); }

  // ==========================================================
  // RATE
  // ==========================================================
  private newChargeRow() {
    return {
      chargeType: '', currency: 'INR', exchangeRate: '1', ratePerUnit: '', unit: '',
      noOfUnits: '1', netAmt: '', taxPct: '0', taxTotal: '', total: '',
      payableBy: 'S', billStatus: 'DRAFT_BILL', remarks: '',
    };
  }

    addCharge() { this.openCharge(-1); }

  // addCharge() { this.charges.push(this.newChargeRow()); }

  // ==========================================================
  // EXPORT CHARGE TYPE MASTER (Rate grid: dropdown + "+" popup)
  // Separate from the Quotation charge types. DESIGN PHASE: kept in memory only;
  // backend later → its own API (e.g. expChargeType/getChargeTypes, expChargeType/create).
  // ==========================================================
  chargeTypes: any[] = [];
  ctForm: FormGroup = new FormGroup({});

  /** Charge Type popup: a foreign-currency charge (USD freight, FSC …) defaults to no GST; back to INR restores 18% */
  private ctGstAuto = false;
  onCtCurrency(form: FormGroup) {
    const cur = `${form.value.currency || 'INR'}`.toUpperCase();
    if (cur !== 'INR') {
      if (form.value.gstApplicable || +form.value.gstPercent) this.ctGstAuto = true;
      form.patchValue({ gstApplicable: false, gstPercent: '0' });
    } else if (this.ctGstAuto) {
      this.ctGstAuto = false;
      form.patchValue({ gstApplicable: true, gstPercent: '18' });
    }
  }
  ctTargetRow: any = null;          // rate row that opened the popup (gets the new charge type)
  isSavingCt = false;
  ctStOpen = false;                 // shipment-type multi-select open?

  ctModes = ['DIRECT EXPENSES', 'DIRECT INCOMES', 'INDIRECT EXPENSES', 'INDIRECT INCOMES',
             'CURRENT LIABILITIES', 'LOANS (LIABILITY)', 'CURRENT ASSETS', 'DUTIES & TAXES'];
  ctLedgerGroups = ['PURCHASE ACCOUNTS', 'SALES ACCOUNTS', 'DIRECT EXPENSES', 'INDIRECT EXPENSES',
                    'CURRENT ASSETS', 'CURRENT LIABILITIES', 'DUTIES & TAXES'];
  ctBalanceTypes = ['Dr', 'Cr'];
  ctApplicableTo = ['ALL', 'EXPORT', 'IMPORT'];
  ctActiveOptions = ['ACTIVE', 'INACTIVE'];
  ctServiceTaxCategories = ['C&F', 'GTA', 'OTHER'];
  ctPayableBy = ['S', 'B'];
  // Service Accounting Codes: Masters → Dropdown Options → SAC Code (this list is only used until that has entries)
  ctSacCodes = ['996711', '996712', '996713', '996719', '996791', '998519'];
  ctPurchaseBillTypes = ['PURCHASE BILL', 'DEBIT NOTE', 'CREDIT NOTE'];
  ctExpenseTowards = ['SHIPPER', 'CONSIGNEE', 'COMPANY'];
  ctAllShipmentTypes = [
    'EXP_SEA_FCL', 'EXP_SEA_LCL', 'EXP_AIR', 'EXP_OTHERS',
    'IMP_SEA_FCL', 'IMP_SEA_LCL', 'IMP_AIR', 'IMP_OTHERS', 'IMP_EXBOND', 'IMP_BREAKBULK',
    'CROSSCOUNTRY_EXP_FCL', 'CROSSCOUNTRY_EXP_LCL', 'CROSSCOUNTRY_EXP_AIR',
    'CROSSCOUNTRY_IMP_FCL', 'CROSSCOUNTRY_IMP_LCL', 'CROSSCOUNTRY_IMP_AIR',
  ];

  loadChargeTypes() {
    this.api.post('expChargeType/getChargeTypes', {}).subscribe({
      next: (res: any) => { this.chargeTypes = res?.data || []; },
      error: () => { this.chargeTypes = []; }
    });
  }

  private initCtForm() {
    const fc = (v: any = '') => new FormControl(v);
    this.ctForm = new FormGroup({
      mode: fc('DIRECT INCOMES'), chargeName: fc(), chargeDescription: fc(), chargeCode: fc(),
      accountingName: fc(), ledgerGroup: fc(), openingBalanceType: fc(), ledgerOpeningBalance: fc('0'),
      ledgerBalanceDate: fc(), applicableTo: fc('ALL'), defaultRate: fc(), currency: fc('INR'),
      sequenceNo: fc(), isActive: fc('ACTIVE'), gstApplicable: fc(true), gstPercent: fc('18'),
      shipmentTypes: fc([] as string[]), incotermsChargeGroup: fc(), serviceTaxCategory: fc(),
      payableBy: fc('S'), serviceAccountingCode: fc('996719'),
      tdsApplicable: fc(false), purchaseBillType: fc(), expenseTowards: fc(), sellingBillType: fc(),
      buyrateCompanyType: fc(),
    });
  }

  openChargeTypeModal(row: any) {
    this.ctGstAuto = false;
    this.ctTargetRow = row;
    this.initCtForm();
    const name = `${row?.chargeType || ''}`.trim();
    const st = this.booking.value.shipmentType;
    this.ctForm.patchValue({
      chargeName: name, chargeDescription: name, chargeCode: name, accountingName: name,
      shipmentTypes: st ? [st] : [],
    });
    this.ctStOpen = false;
    $('#expChargeTypeModal').modal('show');
  }

  closeChargeTypeModal() {
    $('#expChargeTypeModal').modal('hide');
    this.ctTargetRow = null;
    this.ctStOpen = false;
  }

  /** typing the Charge Name fills description / code / accounting name while they still match */
  onCtNameInput() {
    const f = this.ctForm.value, n = `${f.chargeName || ''}`.toUpperCase();
    this.ctForm.patchValue({ chargeName: n }, { emitEvent: false });
    ['chargeDescription', 'chargeCode', 'accountingName'].forEach(k => {
      if (!f[k] || n.startsWith(`${f[k]}`) || `${f[k]}`.startsWith(n)) this.ctForm.patchValue({ [k]: n });
    });
  }

  // shipment-type multi-select inside the popup
  get ctShipmentTypes(): string[] { return this.ctForm.value.shipmentTypes || []; }
  get ctStLabel(): string {
    const n = this.ctShipmentTypes.length;
    return !n ? 'Select Shipment Type' : n <= 2 ? this.ctShipmentTypes.map(v => this.shipmentTypeLabel(v)).join(', ') : `${n} items selected`;
  }
  ctToggleSt(v: string) {
    const list = [...this.ctShipmentTypes];
    const i = list.indexOf(v);
    i >= 0 ? list.splice(i, 1) : list.push(v);
    this.ctForm.patchValue({ shipmentTypes: list });
  }
  ctToggleAllSt(ev: any) {
    this.ctForm.patchValue({ shipmentTypes: ev.target.checked ? [...this.ctAllShipmentTypes] : [] });
  }

  saveChargeType() {
    const f = this.ctForm.getRawValue();
    if (!`${f.chargeName || ''}`.trim())  { this.api.solidErrorMessage('Charge Name is required'); return; }
    if (!f.mode)                          { this.api.solidErrorMessage('Select Mode'); return; }
    if (!f.isActive)                      { this.api.solidErrorMessage('Select Is Active'); return; }
    if (!f.shipmentTypes?.length)         { this.api.solidErrorMessage('Select at least one Shipment Type'); return; }
    if (!f.serviceAccountingCode)         { this.api.solidErrorMessage('Select Service Accounting Code'); return; }
    if (f.gstApplicable && !(parseFloat(f.gstPercent) >= 0)) { this.api.solidErrorMessage('Enter GST Percentage'); return; }

    const name = `${f.chargeName}`.trim();
    if (this.chargeTypes.some(t => `${t.chargeName}`.toLowerCase() === name.toLowerCase())) {
      this.api.solidErrorMessage('Charge type already exists'); return;
    }

    if (this.isSavingCt) return;
    this.isSavingCt = true;
    this.api.post('expChargeType/create', { ...f, chargeName: name, gstPercent: f.gstApplicable ? f.gstPercent : '' }).subscribe({
      next: (res: any) => {
        this.isSavingCt = false;
        if (res?.status !== 1) { this.api.solidErrorMessage(res?.message || 'Failed to add charge type'); return; }
        const created = res.data;
        this.chargeTypes = [...this.chargeTypes, created]
          .sort((a, b) => `${a.chargeName}`.localeCompare(`${b.chargeName}`));
        if (this.ctTargetRow && this.ctTargetRow === this.pbLine) this.onPurchaseLineCharge(created.chargeName);   // opened from a purchase line
        else if (this.ctTargetRow) this.applyChargeType(this.ctTargetRow, created.chargeName);
        this.api.successMessage(res.message || 'Charge type added');
        this.closeChargeTypeModal();
      },
      error: (err: any) => {
        this.isSavingCt = false;
        this.api.solidErrorMessage(err?.error?.message || 'Failed to add charge type');
      }
    });
  }

  /** keeps an older/free-text charge name visible in the dropdown */
  isKnownChargeType(name: string): boolean { return this.chargeTypes.some(t => t.chargeName === name); }

  ctHistory() { this.api.solidErrorMessage('Charge type history — comes with the backend.'); }

  /** picking a charge type in a rate row copies its defaults (currency, rate, GST %, payable by) */
  applyChargeType(row: any, name: string) {
    row.chargeType = name;
    const ct = this.chargeTypes.find(t => t.chargeName === name);
    if (ct) {
      if (ct.currency)    row.currency    = ct.currency;
      if (ct.defaultRate) row.ratePerUnit = ct.defaultRate;
      if (ct.payableBy)   row.payableBy   = ct.payableBy;
      row.taxPct = ct.gstApplicable ? (ct.gstPercent || '0') : '0';
      if (row.currency === 'INR') row.exchangeRate = '1';
    }
    this.recalc(row);
    if (row === this.chEdit) { unmarkLine(row); this.applyContractRate(row); }   // Selling / Provisional charge popup
  }

  // ---------- contract rates (Export → Contract / Import → Contract IMP) ----------
  private _contractRates?: ContractRates;
  get contractRates(): ContractRates { return this._contractRates ??= new ContractRates(this.api); }   // made on first use (api is ready by then)
  contractNote = contractNote;
  discountPct = discountPct;
  contractChecking = false;

  /** whose contract a charge line uses: Payable By S → Shipper, B → Consignee, else the Booking Party */
  contractCompanyFor(row: any): string {
    const v = this.booking.value;
    const by = `${row?.payableBy || ''}`.toUpperCase();
    return (by === 'S' ? v.shipper : by === 'B' ? v.consignee : '') || v.bookingParty || '';
  }

  /** the booking's only container type (so a 20GP / 40HC contract line is preferred), else '' */
  private bookingContainerType(): string {
    const types = Array.from(new Set((this.containers || []).map((c: any) => `${c.contType || c.containerType || ''}`.toUpperCase()).filter(Boolean)));
    return types.length === 1 ? types[0] : '';
  }

  /**
   * If the company has a contract valid on the booking date for this charge type, its rate is filled in
   * (Selling → contract selling rate, Provisional → contract buying rate) and the line is tagged CONTRACT.
   */
  async applyContractRate(row: any) {
    if (!row?.chargeType || this.rateTab === 'PURCHASE') return;
    const v = this.booking.value;
    const company = this.contractCompanyFor(row);
    const name = row.chargeType, by = row.payableBy;
    if (!company) { if (row.contractNo) this.dropContract(row); return; }
    this.contractChecking = true;
    const l = await this.contractRates.find({
      company, shipmentType: v.shipmentType, originPort: v.originPort, destinationPort: v.destinationPort,
      date: v.bookingDate || new Date().toISOString().slice(0, 10),
    }, name, this.bookingContainerType());
    this.contractChecking = false;
    if (row !== this.chEdit || row.chargeType !== name || row.payableBy !== by) return;   // changed while reading
    if (!l) { if (row.contractNo) this.dropContract(row); return; }
    const ct = this.chargeTypes.find(t => t.chargeName === name);
    const rate = this.rateTab === 'PROVISIONAL' ? +l.buyingRate || 0 : +l.sellingRate || 0;
    if (!(rate > 0)) return;
    markLine(row, l, rate, +(ct?.defaultRate || 0));
    row.ratePerUnit = String(rate);
    row.currency = `${l.currency || row.currency || 'INR'}`.toUpperCase();
    row.exchangeRate = row.currency === 'INR' ? '1' : String(this.buyRateFor(row.currency) || row.exchangeRate || '');
    if (!row.unit && l.unit) row.unit = l.unit;
    row.taxPct = String(l.gst ? (+l.gstPer || 0) : 0);
    this.recalc(row);
  }

  /** no contract any more (e.g. Payable By changed to a party without one) → back to the standard rate */
  private dropContract(row: any) {
    const std = row.stdRate;
    unmarkLine(row);
    row.ratePerUnit = std ? String(std) : '';
    this.recalc(row);
  }

  onChargePayableBy() { this.applyContractRate(this.chEdit); }

  /** the rate was typed over the contract rate */
  contractEdited(row: any): boolean { return !!row?.contractNo && +row.ratePerUnit !== +row.contractRate; }

  // ---------- GET RATES FROM CONTRACT (Rate → Selling / Provisional) ----------
  ctrBy: 'S' | 'B' = 'S';                 // whose contract: Shipper (S) / Consignee (B)
  ctrLines: any[] = [];                   // contract lines + { pick, qty, rate, already }
  ctrExRates: Record<string, number> = {};
  ctrLoading = false;
  /** CHARGES = Rate tab (Selling / Provisional), PURCHASE = the purchase bill popup's lines */
  ctrTarget: 'CHARGES' | 'PURCHASE' = 'CHARGES';
  /** buying rate for Provisional and purchase bills, selling rate for Selling */
  get ctrBuying(): boolean { return this.ctrTarget === 'PURCHASE' || this.rateTab === 'PROVISIONAL'; }

  get ctrCompany(): string { return this.contractCompanyFor({ payableBy: this.ctrBy }); }
  get ctrDate(): string { return this.booking.value.bookingDate || new Date().toISOString().slice(0, 10); }

  openContractRates(target: 'CHARGES' | 'PURCHASE' = 'CHARGES') {
    if (target === 'CHARGES' && this.rateTab === 'PURCHASE') return;
    this.ctrTarget = target;
    const v = this.booking.value;
    this.ctrBy = v.shipper ? 'S' : v.consignee ? 'B' : 'S';
    if (!this.ctrCompany) { this.api.solidErrorMessage('Fill the Shipper / Consignee or Booking Party first'); return; }
    this.contractRates.clear();
    this.loadContractLines();
    $('#bkContractModal').modal('show');
  }
  closeContractRates() { $('#bkContractModal').modal('hide'); this.ctrLines = []; }

  /** containers of this type in the booking ("2*40 HC, 1*20 GP" on Main, else the Container tab) */
  private containerQty(type: string): number {
    const k = (t: any) => `${t || ''}`.replace(/\s+/g, '').toUpperCase();
    const noc = `${this.booking.value.noOfContainer || ''}`.split(',').map(p => p.trim()).filter(Boolean).map(p => {
      const m = p.match(/^(\d+)\s*(?:[*xX×]\s*(.+))?$/);
      return m ? { n: +m[1], type: k(m[2]) } : null;
    }).filter(Boolean) as { n: number; type: string }[];
    if (noc.length) {
      const hit = type ? noc.filter(r => r.type === k(type)) : noc;
      return hit.reduce((s, r) => s + r.n, 0);
    }
    const rows = (this.containers || []).filter((c: any) => !type || k(c.contType) === k(type));
    return rows.length;
  }

  async loadContractLines() {
    const v = this.booking.value, company = this.ctrCompany;
    this.ctrLines = [];
    if (!company) return;
    this.ctrLoading = true;
    const lines = await this.contractRates.lines({
      company, shipmentType: v.shipmentType, originPort: v.originPort, destinationPort: v.destinationPort, date: this.ctrDate,
    });
    this.ctrLoading = false;
    const prov = this.ctrBuying;
    const have = this.ctrTarget === 'PURCHASE'
      ? new Set((this.pbEdit?.lines || []).map((c: any) => `${c.chargeType}|${c.contractNo || ''}|${this.ctrBy}`))
      : new Set(this.charges.map((c: any) => `${c.chargeType}|${c.contractNo || ''}|${c.payableBy}`));
    this.ctrLines = lines.map(l => {
      const rate = prov ? +l.buyingRate || 0 : +l.sellingRate || 0;
      const isCont = `${l.unit || ''}`.toUpperCase() === 'CONTAINER';
      const n = isCont ? this.containerQty(l.containerType) : 1;
      const already = have.has(`${l.chargeType}|${l.contractNo}|${this.ctrBy}`);
      return { ...l, rate, qty: n || 1, inShipment: !isCont || !l.containerType || n > 0, already,
               pick: rate > 0 && !already && (!isCont || !l.containerType || n > 0) };
    });
    this.ctrCurrencies.forEach(cur => { if (!this.ctrExRates[cur]) { const r = this.buyRateFor(cur); this.ctrExRates[cur] = r > 1 ? r : 0; } });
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
    if (this.ctrTarget === 'PURCHASE') {
      // purchase bill lines have no units: Rate = contract buying rate × units
      const r2 = (n: number) => +n.toFixed(2);
      picked.forEach(l => {
        const cur = `${l.currency || 'INR'}`.toUpperCase(), fc = cur !== 'INR';
        const rate = r2(+l.rate * +l.qty), ex = fc ? +this.ctrExRates[cur] : 1, tax = l.gst ? (+l.gstPer || 0) : 0;
        const line: any = { chargeType: l.chargeType, currency: cur, rate: String(rate), exRate: ex, taxPct: tax };
        line.netLc = r2(rate * ex); line.taxLc = r2(line.netLc * tax / 100); line.grossLc = r2(line.netLc + line.taxLc);
        line.netFc = fc ? rate : 0; line.taxFc = fc ? r2(rate * tax / 100) : 0; line.grossFc = fc ? r2(line.netFc + line.taxFc) : 0;
        markLine(line, l, +l.rate, this.stdRateOf(l.chargeType));
        this.pbEdit.lines = [...(this.pbEdit.lines || []), line];
      });
      this.recalcPurchase();
      this.api.successMessage(`${picked.length} contract rate line${picked.length === 1 ? '' : 's'} added to the purchase bill`);
      this.closeContractRates();
      return;
    }
    picked.forEach(l => {
      const cur = `${l.currency || 'INR'}`.toUpperCase();
      const row: any = {
        ...this.newChargeRow(),
        chargeType: l.chargeType, currency: cur, exchangeRate: cur === 'INR' ? '1' : String(this.ctrExRates[cur]),
        ratePerUnit: String(l.rate), unit: l.unit || '', noOfUnits: String(+l.qty),
        taxPct: String(l.gst ? (+l.gstPer || 0) : 0), payableBy: this.ctrBy,
        remarks: [l.containerType, l.remarks].filter(Boolean).join(' · '),
      };
      markLine(row, l, +l.rate, this.stdRateOf(l.chargeType));
      this.recalc(row);
      this.charges.push(row);
    });
    this.api.successMessage(`${picked.length} contract rate line${picked.length === 1 ? '' : 's'} added — click Update to save the booking`);
    this.closeContractRates();
  }
  removeCharge(i: number) { if (this.blockIfBilled(this.charges[i])) return; this.charges.splice(i, 1); }

  // ==========================================================
  // RATE → PURCHASE  (sub tabs: Purchase bills | Vouchers), per FFR / CHA
  // ==========================================================
  purchaseSubTab: 'PURCHASE' | 'VOUCHER' = 'PURCHASE';
  purchaseBills: any[] = [];
  vouchers: any[] = [];

  purchaseBillTypes = ['TRANSPORT CHARGES', 'FREIGHT CHARGES', 'CFS CHARGES', 'CUSTOMS CHARGES',
                       'LINER CHARGES', 'DOCUMENTATION CHARGES', 'OTHER CHARGES'];
  purchaseStatuses  = ['DRAFT', 'CONFIRMED', 'CANCELLED'];
  roundingModes     = ['NONE', 'ROUND OFF', 'ROUND UP', 'ROUND DOWN'];
  tdsPercents       = [0, 1, 2, 5, 10];
  paymentModes      = ['CASH', 'CHEQUE', 'NEFT', 'RTGS', 'UPI', 'CARD'];

  get partyPurchaseBills(): any[] { return this.purchaseBills.filter(b => b.party === this.rateParty); }
  get partyVouchers(): any[]      { return this.vouchers.filter(v => v.party === this.rateParty); }

  /** parties on this booking — choices for Payable To (purchase + voucher) */
  get bookingPartyNames(): string[] {
    const b = this.booking?.value || {};
    return [...new Set([b.transporter, b.liner, b.coloader, b.forwarder, b.customHouseAgent,
      b.overseasAgent, b.containerFreightStation, b.shipper, b.consignee].filter(Boolean))];
  }

  /** booking's Exchange Rate panel → buy rate for a currency (INR = 1) */
  private buyRateFor(cur: string): number {
    if (!cur || cur === 'INR') return 1;
    const b = this.booking.value;
    for (const n of [1, 2, 3]) if (b[`cur${n}`] === cur && parseFloat(b[`cur${n}Buy`]) > 0) return parseFloat(b[`cur${n}Buy`]);
    return 1;
  }

  // ── Purchase bill popup ────────────────────────────────
  pbEdit: any = {};
  pbEditIndex = -1;          // index in this.purchaseBills
  pbLine: any = null;        // charge line being edited inside the popup
  pbLineIndex = -1;

  private nextPurchaseNo(): number {
    return this.purchaseBills.reduce((m, b) => Math.max(m, +b.purchaseNo || 0), 0) + 1;
  }

  private newPurchaseBill() {
    return {
      party: this.rateParty,
      purchaseBillType: '', invNo: '', isProforma: false, invoiceDate: new Date().toISOString().slice(0, 10),
      thirdParty: false, payableTo: this.booking.value.transporter || '', branch: '', address: '', taxRegNo: '',
      receivedDate: new Date().toISOString().slice(0, 10), status: 'DRAFT', purchaseNo: this.nextPurchaseNo(),
      lines: [] as any[],
      netTotal: 0, gst: 0, billTotal: 0, roundingMode: 'NONE', customerDirectlyPaid: false, grossTotalInWords: '',
      rcm: false, rcmAmount: 0, selfInvoice: false, estimateTdsPer: 1, estimateTdsAmount: 0, payableAmount: 0,
      paidAmount: 0, outstanding: 0, discount: 0, tds: 0, rebate: '', creditPeriod: 0,
      remarks: '', attachmentName: '',
    };
  }

  addPurchaseBill() { this.openPurchaseBill(-1); }

  openPurchaseBill(index: number) {
    this.pbEditIndex = index;
    const src = index < 0 ? this.newPurchaseBill() : this.purchaseBills[index];
    this.pbEdit = { ...src, lines: (src.lines || []).map((l: any) => ({ ...l })) };
    this.pbLine = null; this.pbLineIndex = -1;
    this.recalcPurchase();
    $('#purchaseModal').modal('show');
  }

  closePurchaseBill() {
    $('#purchaseModal').modal('hide');
    this.pbEdit = {}; this.pbEditIndex = -1; this.pbLine = null; this.pbLineIndex = -1;
  }

  /** "Third Party" unticked → Payable To is one of the booking parties; ticked → free text */
  onThirdPartyToggle() {
    if (!this.pbEdit.thirdParty && !this.bookingPartyNames.includes(this.pbEdit.payableTo)) this.pbEdit.payableTo = '';
  }

  // charge lines inside the purchase bill
  addPurchaseLine() {
    this.pbLine = { chargeType: '', currency: 'INR', rate: '', exRate: 1, taxPct: 0,
                    netLc: 0, taxLc: 0, grossLc: 0, netFc: 0, taxFc: 0, grossFc: 0 };
    this.pbLineIndex = -1;
  }
  editPurchaseLine(i: number) { this.pbLine = { ...this.pbEdit.lines[i] }; this.pbLineIndex = i; }
  cancelPurchaseLine() { this.pbLine = null; this.pbLineIndex = -1; }
  removePurchaseLine(i: number) {
    this.pbEdit.lines.splice(i, 1);
    if (this.pbLineIndex === i) this.cancelPurchaseLine();
    this.recalcPurchase();
  }

  onPurchaseLineCharge(name: string) {
    const l = this.pbLine; l.chargeType = name;
    const ct = this.chargeTypes.find(t => t.chargeName === name);
    if (ct) {
      if (ct.currency)    l.currency = ct.currency;
      if (ct.defaultRate) l.rate = ct.defaultRate;
      l.taxPct = ct.gstApplicable ? (+ct.gstPercent || 0) : 0;
    }
    l.exRate = this.buyRateFor(l.currency);
    this.recalcPurchaseLine();
  }
  onPurchaseLineCurrency() { this.pbLine.exRate = this.buyRateFor(this.pbLine.currency); this.recalcPurchaseLine(); }

  /** LC = local (INR). FC columns only when the line is in a foreign currency. */
  recalcPurchaseLine() {
    const l = this.pbLine, r2 = (n: number) => +n.toFixed(2);
    const rate = parseFloat(l.rate) || 0, ex = parseFloat(l.exRate) || 1, tax = parseFloat(l.taxPct) || 0;
    l.netLc = r2(rate * ex); l.taxLc = r2(l.netLc * tax / 100); l.grossLc = r2(l.netLc + l.taxLc);
    const fc = l.currency && l.currency !== 'INR';
    l.netFc = fc ? r2(rate) : 0; l.taxFc = fc ? r2(rate * tax / 100) : 0; l.grossFc = fc ? r2(l.netFc + l.taxFc) : 0;
  }

  savePurchaseLine() {
    const l = this.pbLine;
    if (!l.chargeType)                 { this.api.solidErrorMessage('Select Charge Type'); return; }
    if (!(parseFloat(l.rate) > 0))     { this.api.solidErrorMessage('Enter Rate'); return; }
    this.recalcPurchaseLine();
    if (this.pbLineIndex < 0) this.pbEdit.lines.push({ ...l }); else this.pbEdit.lines[this.pbLineIndex] = { ...l };
    this.cancelPurchaseLine();
    this.recalcPurchase();
  }

  /** Purchase bill popup → contract buying rates */
  getRatesFromContract() { this.openContractRates('PURCHASE'); }

  /** totals block */
  recalcPurchase() {
    const p = this.pbEdit, r2 = (n: number) => +(+n || 0).toFixed(2), num = (v: any) => parseFloat(v) || 0;
    if (!p.lines) return;
    p.netTotal = r2(p.lines.reduce((t: number, l: any) => t + num(l.netLc), 0));
    p.gst      = r2(p.lines.reduce((t: number, l: any) => t + num(l.taxLc), 0));

    let bill = p.netTotal + p.gst;
    if (p.roundingMode === 'ROUND OFF')  bill = Math.round(bill);
    if (p.roundingMode === 'ROUND UP')   bill = Math.ceil(bill);
    if (p.roundingMode === 'ROUND DOWN') bill = Math.floor(bill);
    p.billTotal = r2(bill);
    p.grossTotalInWords = this.amountInWords(p.billTotal);

    p.rcmAmount         = p.rcm ? p.gst : 0;                                  // reverse charge: GST paid by us, not the vendor
    p.estimateTdsAmount = r2(p.netTotal * num(p.estimateTdsPer) / 100);       // TDS on the taxable value
    p.payableAmount     = r2(p.billTotal - p.rcmAmount - p.estimateTdsAmount);
    p.outstanding       = p.customerDirectlyPaid ? 0
                          : r2(Math.max(0, p.payableAmount - num(p.paidAmount) - num(p.discount) - num(p.rebate)));
  }

  onPurchaseAttachment(ev: any) {
    const f: File | undefined = ev?.target?.files?.[0];
    if (!f) return;
    this.uploadFile(f, 'PURCHASE', (info) => {
      this.pbEdit.attachmentName = info.fileName;
      this.pbEdit.attachmentPath = info.filePath;
    }, () => { ev.target.value = ''; });
  }
  viewPurchaseAttachment() {
    if (this.pbEdit.attachmentPath) { window.open(this.fileUrl(this.pbEdit.attachmentPath), '_blank'); return; }
    this.api.solidErrorMessage('No attachment');
  }

  savePurchaseBill() {
    const p = this.pbEdit;
    if (!p.purchaseBillType)              { this.api.solidErrorMessage('Select Purchase Bill Type'); return; }
    if (!`${p.invNo ?? ''}`.trim() && !p.isProforma) { this.api.solidErrorMessage('Inv No is required (or tick Is Proforma)'); return; }
    if (!p.invoiceDate)                   { this.api.solidErrorMessage('Invoice Date is required'); return; }
    if (!`${p.payableTo ?? ''}`.trim())   { this.api.solidErrorMessage('Payable To is required'); return; }
    if (p.taxRegNo && !/^[0-9]{2}[A-Z0-9]{13}$/i.test(`${p.taxRegNo}`.trim())) { this.api.solidErrorMessage('Tax Reg No (GSTIN) must be 15 characters'); return; }
    if (this.pbLine)                      { this.api.solidErrorMessage('Save or cancel the charge line being edited'); return; }
    if (!p.lines.length)                  { this.api.solidErrorMessage('Add at least one charge'); return; }
    this.recalcPurchase();
    p.taxRegNo = `${p.taxRegNo || ''}`.trim().toUpperCase();

    if (this.pbEditIndex < 0) this.purchaseBills.push({ ...p });
    else this.purchaseBills[this.pbEditIndex] = { ...p };
    this.api.successMessage('Purchase saved');
    this.closePurchaseBill();
  }

  removePurchaseBill(bill: any) { if (this.blockIfBilled(bill)) return; this.purchaseBills = this.purchaseBills.filter(b => b !== bill); }
  editPurchaseBill(bill: any)   { if (this.blockIfBilled(bill)) return; this.openPurchaseBill(this.purchaseBills.indexOf(bill)); }
  purchaseHistory() { this.api.solidErrorMessage('Purchase history — comes with the backend.'); }

  // ── Voucher popup ──────────────────────────────────────
  vcEdit: any = {};
  vcEditIndex = -1;

  addVoucher() { this.openVoucher(-1); }

  openVoucher(index: number) {
    this.vcEditIndex = index;
    this.vcEdit = index < 0
      ? { party: this.rateParty, voucherDate: new Date().toISOString().slice(0, 10), voucherRef: '',
          payableTo: '', towards: '', rate: '', noOfUnits: 1, amount: 0, remarks: '', pymtMode: '' }
      : { ...this.vouchers[index] };
    $('#voucherModal').modal('show');
  }

  closeVoucher() { $('#voucherModal').modal('hide'); this.vcEdit = {}; this.vcEditIndex = -1; }

  recalcVoucher() {
    const v = this.vcEdit;
    v.amount = +((parseFloat(v.rate) || 0) * (parseFloat(v.noOfUnits) || 0)).toFixed(2);
  }

  onVoucherTowards(name: string) {
    this.vcEdit.towards = name;
    const ct = this.chargeTypes.find(t => t.chargeName === name);
    if (ct?.defaultRate && !this.vcEdit.rate) { this.vcEdit.rate = ct.defaultRate; this.recalcVoucher(); }
  }

  saveVoucher() {
    const v = this.vcEdit;
    if (!v.voucherDate)               { this.api.solidErrorMessage('Voucher Date is required'); return; }
    if (!v.payableTo)                 { this.api.solidErrorMessage('Select Payable To'); return; }
    if (!v.towards)                   { this.api.solidErrorMessage('Select Towards'); return; }
    this.recalcVoucher();
    if (!(v.amount > 0))              { this.api.solidErrorMessage('Enter Rate and No of Units'); return; }
    if (!v.pymtMode)                  { this.api.solidErrorMessage('Select Payment Mode'); return; }

    if (this.vcEditIndex < 0) this.vouchers.push({ ...v }); else this.vouchers[this.vcEditIndex] = { ...v };
    this.api.successMessage('Voucher saved');
    this.closeVoucher();
  }

  editVoucher(v: any)   { this.openVoucher(this.vouchers.indexOf(v)); }
  removeVoucher(v: any) { this.vouchers = this.vouchers.filter(x => x !== v); }

  sumOf(list: any[], key: string): number { return (list || []).reduce((t, x) => t + (parseFloat(x[key]) || 0), 0); }

  /** 37000 → "RUPEES THIRTY SEVEN THOUSAND ONLY" (Indian numbering: lakh / crore) */
  amountInWords(value: number): string {
    const n = Math.round((+value || 0) * 100);
    const rupees = Math.floor(n / 100), paise = n % 100;
    if (!rupees && !paise) return '';
    const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE',
                  'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
    const two = (x: number) => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`;
    const three = (x: number) => {
      const h = Math.floor(x / 100), r = x % 100;
      return [h ? `${ones[h]} HUNDRED` : '', r ? two(r) : ''].filter(Boolean).join(' ');
    };
    const words = (x: number): string => {
      if (!x) return '';
      const crore = Math.floor(x / 10000000); x %= 10000000;
      const lakh  = Math.floor(x / 100000);   x %= 100000;
      const thou  = Math.floor(x / 1000);     x %= 1000;
      return [crore ? `${words(crore)} CRORE` : '', lakh ? `${two(lakh)} LAKH` : '',
              thou ? `${two(thou)} THOUSAND` : '', x ? three(x) : ''].filter(Boolean).join(' ');
    };
    let out = `RUPEES ${words(rupees) || 'ZERO'}`;
    if (paise) out += ` AND ${two(paise)} PAISE`;
    return `${out} ONLY`;
  }


  recalc(c: any) {
    const rate  = parseFloat(c.ratePerUnit) || 0;
    const units = parseFloat(c.noOfUnits) || 0;
    const ex    = parseFloat(c.exchangeRate) || 1;
    const net   = rate * units * ex;
    const taxPct = parseFloat(c.taxPct) || 0;
    const taxTotal = (net * taxPct) / 100;
    c.netAmt   = net.toFixed(2);
    c.taxTotal = taxTotal.toFixed(2);
    c.total    = (net + taxTotal).toFixed(2);
  }
  chargeTotal(list: any[]): number {
    return (list || []).reduce((s, c) => s + (parseFloat(c.total) || 0), 0);
  }

  // ── "+" next to Package Type / Cargo Type → add the option to Masters → Dropdown Options ──
  optionType: 'PACKAGE_TYPE' | 'CARGO_TYPE' = 'PACKAGE_TYPE';
  optionName = '';
  optionSaving = false;
  openAddOption(type: 'PACKAGE_TYPE' | 'CARGO_TYPE') {
    this.optionType = type; this.optionName = '';
    $('#addOptionModal').modal('show');
  }
  closeAddOption() { $('#addOptionModal').modal('hide'); }
  saveAddOption() {
    const name = `${this.optionName || ''}`.trim().toUpperCase();
    if (!name) { this.api.solidErrorMessage('Enter a name'); return; }
    const list = this.optionType === 'CARGO_TYPE' ? this.cargoTypes : this.packageTypes;
    const control = this.optionType === 'CARGO_TYPE' ? 'cargoType' : 'packageType';
    const done = () => {
      if (!list.includes(name)) { list.push(name); list.sort(); }
      this.booking.patchValue({ [control]: name });   // select the new option straight away
      this.closeAddOption();
    };
    const existing = list.find(x => `${x}`.toUpperCase() === name);
    if (existing) { this.booking.patchValue({ [control]: existing }); this.closeAddOption(); return; }
    if (this.optionSaving) return;
    this.optionSaving = true;
    this.api.post('master/addMaster', { type: this.optionType, name }).subscribe({
      next: (r: any) => {
        this.optionSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not add'); return; }
        this.api.successMessage(r.message || 'Added');
        done();
      },
      error: (e: any) => {
        this.optionSaving = false;
        if (e?.status === 409) { done(); return; }   // already in Masters (just not loaded yet)
        this.api.solidErrorMessage(e?.error?.message || 'Could not add');
      },
    });
  }

  // ==========================================================
  // MASTER "+" BUTTONS
  // ==========================================================
  addParty(type: string) {
    if (type === 'vessel')  { this.openVesselModal(); return; }
    if (type === 'package') { this.openCbmModal(); return; }
    const field = type === 'cfs' ? 'containerFreightStation' : type;
    if (this.PARTY[field]) { this.openCompanyForm(field); return; }
    this.api.solidErrorMessage('Coming soon.');
  }

  // ==========================================================
  // PARTIES ← COMPANY MASTER
  // Each party field picks a company of its type; Branch lists that company's cities.
  // ==========================================================
  @ViewChild(CompanyFormComponent) companyForm!: CompanyFormComponent;

  readonly PARTY: { [field: string]: { type: string; branch?: string } } = {
    shipper:                 { type: 'SHIPPER',        branch: 'shipperBranch' },
    consignee:               { type: 'CONSIGNEE',      branch: 'consigneeBranch' },
    forwarder:               { type: 'FORWARDER' },
    customHouseAgent:        { type: 'CHA' },
    transporter:             { type: 'TRANSPORTER' },
    liner:                   { type: 'LINER',          branch: 'linerBranch' },
    coloader:                { type: 'COLOADER',       branch: 'coloaderBranch' },
    notifyParty:             { type: 'NOTIFY_PARTY' },
    overseasAgent:           { type: 'OVERSEAS_AGENT' },
    containerFreightStation: { type: 'CFS' },
  };

  companies: any[] = [];
  companiesByType: { [type: string]: any[] } = {};
  private companyTarget = '';

  loadCompanies(after?: () => void) {
    this.api.post('company/getCompanies', {}).subscribe({
      next: (res: any) => {
        this.companies = res?.data || [];
        this.companiesByType = {};
        this.companies.forEach(c => (c.companyTypes || []).forEach((t: string) =>
          (this.companiesByType[t] = this.companiesByType[t] || []).push(c)));
        after?.();
      },
      error: () => { this.companies = []; this.companiesByType = {}; }
    });
  }

  partyType(field: string) { return this.PARTY[field]?.type || ''; }

  /** the company currently in a party field (by saved id, else by exact name) */
  partyCompany(field: string): any {
    const v = this.booking?.value || {};
    const id = v[`${field}Id`], name = `${v[field] || ''}`.trim().toUpperCase();
    const list = this.companies;   // any company can be any party (a shipper can also be a liner)
    return (id && list.find(c => c.id == id)) || (name && list.find(c => c.companyName === name)) || null;
  }

  /** show the "not in Company Master" hint under a party field */
  isUnknownParty(field: string): boolean {
    const v = this.booking?.value || {};
    if (!`${v[field] || ''}`.trim()) return false;
    if (field === 'forwarder' && v.forwarderInternal) return false;
    if (field === 'customHouseAgent' && v.chaInternal) return false;
    return !this.partyCompany(field);
  }

  /** Branch dropdown = cities of the picked company (keeps an old saved value visible) */
  branchOptions(field: string): string[] {
    const c = this.partyCompany(field);
    const cities: string[] = c ? c.branches.map((b: any) => b.city) : [];
    const cur = this.booking?.value?.[this.PARTY[field]?.branch || ''];
    return cur && !cities.includes(cur) ? [cur, ...cities] : cities;
  }

  /** typed / picked a name → link the company and pre-select its default branch */
  onPartyPicked(field: string, picked?: any) {
    const name = `${this.booking.value[field] || ''}`.trim().toUpperCase();
    const c = picked !== undefined ? picked
      : this.companies.find(x => x.companyName === name) || null;
    const patch: any = { [`${field}Id`]: c ? c.id : '' };
    if (c) patch[field] = c.companyName;
    const bf = this.PARTY[field]?.branch;
    if (bf) {
      const cities = c ? c.branches.map((b: any) => b.city) : [];
      if (!c) { /* keep whatever branch is there */ }
      else if (!cities.includes(this.booking.value[bf])) patch[bf] = (c.branches.find((b: any) => b.isDefault) || c.branches[0])?.city || '';
    }
    this.booking.patchValue(patch);
  }

  /** "+" next to a party → Add Company popup with that type ticked */
  openCompanyForm(field: string) {
    this.companyTarget = field;
    const typed = this.isUnknownParty(field) ? this.booking.value[field] : '';
    this.companyForm.openNew(this.partyType(field), typed);
  }

  onCompanySaved(c: any) {
    const field = this.companyTarget;
    this.loadCompanies(() => {
      if (!field) return;
      if (field === 'forwarder')        this.booking.patchValue({ forwarderInternal: false });
      if (field === 'customHouseAgent') this.booking.patchValue({ chaInternal: false });
      this.booking.patchValue({ [field]: c.companyName });
      this.onPartyPicked(field);
    });
    this.companyTarget = '';
  }

  // ==========================================================
  // VESSEL MASTER (popup from the "+" next to Vessel Name)
  // ==========================================================
  // DESIGN PHASE: vessels are kept in memory only.
  // Backend later: load via POST vessel/getVessels.
  loadVessels() {
    this.api.post('vessel/getVessels', {}).subscribe({
      next: (res: any) => { this.vessels = res?.data || []; },
      error: () => { this.vessels = []; }
    });
  }

  openVesselModal() {
    this.vesselEdit = {
      vesselCode: '', vesselName: '', vesselImo: '',
      liner: this.booking.value.liner || '',      // taken from the booking's Liner (read-only in the popup)
      description: ''
    };
    $('#vesselModal').modal('show');
  }

  closeVessel() {
    $('#vesselModal').modal('hide');
    this.vesselEdit = {};
  }

  saveVessel() {
    const v = this.vesselEdit;
    if (!v.vesselName?.trim()) { this.api.solidErrorMessage('Vessel name is required'); return; }
    if (v.vesselImo?.trim() && !/^\d{7}$/.test(v.vesselImo.trim())) {
      this.api.solidErrorMessage('Vessel IMO must be 7 digits'); return;
    }
    if (this.isSavingVessel) return;
    this.isSavingVessel = true;
    this.api.post('vessel/create', { ...v, vesselName: v.vesselName.trim() }).subscribe({
      next: (res: any) => {
        this.isSavingVessel = false;
        if (res?.status !== 1) { this.api.solidErrorMessage(res?.message || 'Failed to add vessel'); return; }
        const created = res.data;
        this.vessels = [...this.vessels, created]
          .sort((a, b) => (a.vesselName || '').localeCompare(b.vesselName || ''));
        this.booking.patchValue({ vesselName: created.vesselName });   // select the new vessel
        this.api.successMessage(res.message || 'Vessel added');
        this.closeVessel();
      },
      error: (err: any) => {
        this.isSavingVessel = false;
        this.api.solidErrorMessage(err?.error?.message || 'Failed to add vessel');
      }
    });
  }

  // ==========================================================
  // CBM / PACKAGE DETAILS (popup from the "+" next to Package Details)
  // ==========================================================
  cbmUnits = ['MM', 'CM', 'INCH', 'MTR', 'FT'];
  // multiply L × W × H (in the unit) by this to get cubic metres
  private cbmFactor: any = { MM: 0.000000001, CM: 0.000001, INCH: 0.000016387064, MTR: 1, FT: 0.028316846592 };

  /** dimensions that can't be right for the chosen unit (e.g. 1200 × 2500 typed with MTR) → hint under the row */
  cbmUnitHint(r: any): string {
    const dims = [r.length, r.width, r.height].map((v: any) => parseFloat(v) || 0);
    const big = Math.max(...dims);
    if (!big) return '';
    const maxFor: any = { MTR: 20, FT: 60, INCH: 700, CM: 1800 };   // larger than a 40' container
    if (maxFor[r.unit] && big > maxFor[r.unit]) {
      const guess = big >= 200 ? 'MM' : 'CM';
      return `${big} ${r.unit} is too big for one package — are the sizes in ${guess}? Change UNIT to ${guess}.`;
    }
    return '';
  }

  private newCbmRow() {
    return {
      noOfPackages: '', packageType: '', length: '', width: '', height: '', unit: 'CM',
      volume: '', noOfPieces: '', grossWtPerPkg: '', totalGrossWt: '', itemDesc: '',
      editing: true,
    };
  }

  openCbmModal() {
    this.cbmRows = this.packageLines.length
      ? this.packageLines.map(r => ({ ...r, editing: false }))
      : [this.newCbmRow()];
    $('#cbmModal').modal('show');
  }

  closeCbm() {
    $('#cbmModal').modal('hide');
    this.cbmRows = [];
  }

  addCbmRow() { this.cbmRows.push(this.newCbmRow()); }

  removeCbmRow(i: number) { this.cbmRows.splice(i, 1); }

  // volume (CBM) = L × W × H × packages, converted from the unit; total gross wt = packages × per-pkg wt
  recalcCbmRow(r: any) {
    const n  = parseFloat(r.noOfPackages) || 0;
    const l  = parseFloat(r.length) || 0, w = parseFloat(r.width) || 0, h = parseFloat(r.height) || 0;
    const f  = this.cbmFactor[r.unit] || 0;
    r.volume = (n && l && w && h && f) ? (l * w * h * n * f).toFixed(3) : '';
    const g  = parseFloat(r.grossWtPerPkg) || 0;
    r.totalGrossWt = (n && g) ? (n * g).toFixed(2) : '';
  }

  private cbmRowValid(r: any): boolean {
    if (!(parseFloat(r.noOfPackages) > 0)) { this.api.solidErrorMessage('Enter No of Packages'); return false; }
    if (!r.packageType)                    { this.api.solidErrorMessage('Select Package Type'); return false; }
    return true;
  }

  toggleCbmRow(r: any) {
    if (r.editing) {
      this.recalcCbmRow(r);
      if (!this.cbmRowValid(r)) return;
    }
    r.editing = !r.editing;
  }

  cbmTotal(key: string): number {
    return this.cbmRows.reduce((s, r) => s + (parseFloat(r[key]) || 0), 0);
  }

  saveCbm() {
    // drop completely empty rows, validate the rest
    const rows = this.cbmRows.filter(r =>
      ['noOfPackages', 'packageType', 'length', 'width', 'height', 'grossWtPerPkg', 'itemDesc'].some(k => `${r[k] ?? ''}`.trim() !== ''));
    for (const r of rows) { this.recalcCbmRow(r); if (!this.cbmRowValid(r)) return; }

    this.packageLines = rows.map(({ editing, ...r }) => r);

    if (this.packageLines.length) {
      const pkgs   = this.packageLines.reduce((s, r) => s + (parseFloat(r.noOfPackages) || 0), 0);
      const vol    = this.packageLines.reduce((s, r) => s + (parseFloat(r.volume) || 0), 0);
      const gross  = this.packageLines.reduce((s, r) => s + (parseFloat(r.totalGrossWt) || 0), 0);
      const types  = [...new Set(this.packageLines.map(r => r.packageType).filter(Boolean))];
      const summary = this.packageLines.map(r => `${r.noOfPackages} ${r.packageType}`).join(', ');

      const patch: any = {
        packageDetails: summary,
        noOfPackages:   String(pkgs),
        volumeCbm:      vol ? vol.toFixed(3) : this.booking.value.volumeCbm,
        grossWt:        gross ? gross.toFixed(2) : this.booking.value.grossWt,
      };
      if (types.length === 1) patch.packageType = types[0];
      this.booking.patchValue(patch);
    }

    this.api.successMessage('Package details updated');
    this.closeCbm();
  }

  printCbm() {
    const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const b = this.booking.value;
    const rows = this.cbmRows.map((r, i) => `<tr>
        <td>${i + 1}</td><td>${esc(r.noOfPackages)}</td><td>${esc(r.packageType)}</td>
        <td>${esc(r.length)}</td><td>${esc(r.width)}</td><td>${esc(r.height)}</td><td>${esc(r.unit)}</td>
        <td>${esc(r.volume)}</td><td>${esc(r.noOfPieces)}</td><td>${esc(r.grossWtPerPkg)}</td>
        <td>${esc(r.totalGrossWt)}</td><td>${esc(r.itemDesc)}</td></tr>`).join('');

    const w = window.open('', '_blank', 'width=1000,height=700');
    if (!w) { this.api.solidErrorMessage('Allow pop-ups to print'); return; }
    w.document.write(`<html><head><title>CBM - ${esc(b.bookingNo || 'New Booking')}</title>
      <style>
        body{font-family:Arial,sans-serif;font-size:12px;padding:20px}
        h3{margin:0 0 4px} .meta{margin-bottom:12px;color:#444}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #999;padding:5px;text-align:left}
        th{background:#eef2f7} tfoot td{font-weight:bold}
      </style></head><body>
      <h3>${esc(this.internalCompanyName)}</h3>
      <div class="meta">CBM / Package Details &nbsp;|&nbsp; Booking: ${esc(b.bookingNo || '-')} &nbsp;|&nbsp;
        Shipper: ${esc(b.shipper || '-')} &nbsp;|&nbsp; Consignee: ${esc(b.consignee || '-')}</div>
      <table><thead><tr><th>#</th><th>No of Pkgs</th><th>Pkg Type</th><th>Length</th><th>Width</th><th>Height</th>
        <th>Unit</th><th>Volume (CBM)</th><th>No of Pieces</th><th>Gross Wt / Pkg</th><th>Total Gross Wt</th><th>Item Desc</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td>Total</td><td>${this.cbmTotal('noOfPackages')}</td><td colspan="5"></td>
        <td>${this.cbmTotal('volume').toFixed(3)}</td><td>${this.cbmTotal('noOfPieces')}</td><td></td>
        <td>${this.cbmTotal('totalGrossWt').toFixed(2)}</td><td></td></tr></tfoot></table>
      <script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
  }

  // ==========================================================
  // PAGINATION
  // ==========================================================
  getTotalPages(): number { return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10)); }
  getPages(): number[] { return Array.from({ length: this.getTotalPages() }, (_, i) => i + 1); }
  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page;
    this.loadBookings(true);
  }

  // ==========================================================
  // DELETE
  // ==========================================================
  deleteBooking(id: any) { this.deleteId = id; $('#modaldemo1').modal('show'); }
  cancelDelete() { $('#modaldemo1').modal('hide'); this.deleteId = null; }
  confirmDelete() {
    if (!this.deleteId) return;
    this.api.post('impBooking/update', { id: this.deleteId, status: 2 }).subscribe({
      next: () => {
        $('#modaldemo1').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.deleteId = null; this.loadBookings(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  toggleOne(id: number, ev: any) { ev?.target?.checked ? this.selectedIds.add(Number(id)) : this.selectedIds.delete(Number(id)); }
  toggleAll(ev: any) { if (!ev?.target?.checked) { this.selectedIds.clear(); return; } this.bookings.forEach((x: any) => this.selectedIds.add(Number(x.id))); }
  isAllSelected(): boolean { if (!this.bookings?.length) return false; return this.bookings.every((x: any) => this.selectedIds.has(Number(x.id))); }
  openDeleteSelected() { if (!this.selectedIds.size) return; this.deleteIds = Array.from(this.selectedIds); $('#bulkDeleteModal').modal('show'); }
  cancelBulkDelete() { $('#bulkDeleteModal').modal('hide'); this.deleteIds = []; }
  confirmBulkDelete() {
    if (!this.deleteIds.length) return;
    this.api.post('impBooking/bulkUpdate', { ids: this.deleteIds, status: 2 }).subscribe({
      next: () => {
        $('#bulkDeleteModal').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.selectedIds.clear(); this.deleteIds = []; this.loadBookings(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }



openCharge(index: number) {
  if (index >= 0 && this.blockIfBilled(this.charges[index])) return;
  this.chEditIndex = index;
  this.chEdit = index < 0 ? this.newChargeRow() : { ...this.charges[index] };
  this.contractRates.clear();          // pick up contracts added since
  $('#chargeModal').modal('show');
}

closeCharge() {
  $('#chargeModal').modal('hide');
  this.chEdit = {};
  this.chEditIndex = -1;
}

onChargeCurrency() {
  if (this.chEdit.currency === 'INR') this.chEdit.exchangeRate = '1';
  else this.chEdit.exchangeRate = String(this.buyRateFor(this.chEdit.currency));
  this.recalc(this.chEdit);
}

saveCharge() {
  const c = this.chEdit;
  if (!c.chargeType)                 { this.api.solidErrorMessage('Select Charge Type'); return; }
  if (!(parseFloat(c.ratePerUnit) > 0)) { this.api.solidErrorMessage('Enter Rate/Unit'); return; }
  if (!(parseFloat(c.noOfUnits) > 0))   { this.api.solidErrorMessage('Enter No Of Units'); return; }
  this.recalc(c);
  if (this.chEditIndex < 0) this.charges.push({ ...c });
  else this.charges[this.chEditIndex] = { ...c };
  this.closeCharge();
}


}